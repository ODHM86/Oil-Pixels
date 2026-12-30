'use strict';
/* Acquisition underwriting in nominal USD, FIELD volumes, monthly periods.
 * Inputs and results remain private to this tab. The deterministic kernel can
 * run in Node without any workspace, network, tenant or trading credentials.
 * See docs/economics.md for basis, timing, linkage and rounding conventions. */
const OilAcquisition = (() => {
  const version='oilpixels.acquisition/1.0.0';
  const requireValue=(ok,message)=>{if(!ok)throw new Error(message);};
  const pct=(label,x,max=100)=>[label,'%',x,0,max];
  const usd=(label,x)=>[label,'USD',x,0,1e12];
  const price=(label,x,u='USD/STB')=>[label,u,x,0,10000];
  const quantity=(label,x)=>[label,'STB/d',x,0,1e8];
  const count=(label,x,hi=500,lo=0)=>[label,'',x,lo,hi];
  const groups=[
    ['Data room|Datos', {
      history:['Monthly totals · YYYY-MM, STB oil, Mscf net gas, bbl water [, days reported]|Totales mensuales · AAAA-MM, aceite STB, gas neto Mscf, agua bbl [, días reportados]','text',
        '2025-01,17050,13640,9200\n2025-02,14840,11872,8600\n2025-03,15500,12400,9687.5'],
      los:['Gross lease operating expense · YYYY-MM, USD|Gasto bruto de operación · AAAA-MM, USD','text','2025-01,70000\n2025-02,66500\n2025-03,71500'],
      jump:pct('Flag rate changes above|Marcar cambios de caudal mayores a',40,1e4)
    }],
    ['Interests & upside|Base y potencial',{
      wells:count('Existing PDP wells|Pozos PDP actuales',3,1e5,1),oil:quantity('Total PDP oil|Aceite PDP total',500),
      restarts:count('PDNP restarts|Reactivaciones PDNP',1),restartOil:quantity('Oil per restart|Aceite por reactivación',100),
      restartPos:pct('Restart success|Éxito de reactivación',75),restartMonth:count('Restart month|Mes de reactivación',4,600,1),
      newWells:count('PUD infill wells|Pozos PUD de relleno',2),newOil:quantity('Oil per infill well|Aceite por pozo nuevo',240),
      newPos:pct('Infill success|Éxito de desarrollo',65),newMonth:count('Infill month|Mes de desarrollo',12,600,1),
      pos:pct('Exploration success|Éxito exploratorio',30),resource:usd('Success value before test|Valor de éxito antes de prueba',4500000),
      dry:usd('Dry-hole loss|Pérdida en pozo seco',650000),appraise:usd('Appraisal cost|Costo de evaluación',220000)
    }],
    ['Forecast|Pronóstico',{
      horizon:count('Months|Meses',120,600,1),decline:pct('Nominal decline per year|Declinación nominal anual',30,500),
      b:['Arps exponent b|Exponente b de Arps','',0.8,0,2],terminal:pct('Terminal nominal decline per year|Declinación nominal terminal anual',8,500),
      gor:['Produced GOR|RGA producida','scf/STB',800,0,1e6],wc:pct('Initial water cut|Corte inicial de agua',38.46,99.9),
      growth:['Water cut increase|Incremento del corte de agua','pp/yr',3,0,100],cap:quantity('Oil cap per PDP well · 0 off|Límite de aceite por pozo PDP · 0 inactivo',0),
      test:quantity('Test oil per PDP well · 0 off|Aceite probado por pozo PDP · 0 inactivo',0)
    }],
    ['Prices & fiscal|Precios y fiscalidad',{
      low:price('Low oil|Aceite bajo',48),base:price('Base oil|Aceite base',67),high:price('High oil|Aceite alto',90),basis:price('Oil deduction|Descuento del aceite',3),
      lowGas:price('Low gas|Gas bajo',1.8,'USD/Mscf'),baseGas:price('Base gas|Gas base',3,'USD/Mscf'),
      highGas:price('High gas|Gas alto',5,'USD/Mscf'),gasBasis:price('Gas deduction|Descuento del gas',0.25,'USD/Mscf'),
      wi:pct('Working interest|Participación de trabajo',80),royalty:pct('Royalty burden|Regalía',20),
      nri:pct('Net revenue interest · 0 derives|Participación neta · 0 calcular',0),
      sev:pct('Severance tax|Impuesto de extracción',4.6),adval:pct('Ad valorem proxy|Impuesto ad valorem estimado',2)
    }],
    ['Costs & retirement|Costos y abandono',{
      fixed:usd('Fixed LOE per well-month|Gasto fijo por pozo y mes',9500),
      variable:price('Per liquid barrel|Por volumen de líquido',1.15,'USD/bbl'),disposal:price('Water disposal|Disposición de agua',2,'USD/bbl'),
      gasCost:price('Gas handling|Manejo de gas',0.38,'USD/Mscf'),
      restartCost:usd('Workover per attempt|Intervención por intento',300000),dc:usd('D&C per attempt|Perforación y terminación por intento',2200000),
      length:['Drilled length per well|Longitud perforada por pozo','ft',12000,1,1e6],
      tie:usd('Tie-in per success|Conexión por éxito',170000),aro:usd('P&A per well|Abandono por pozo',115000),
      eor:usd('Late-life intervention per PDP well|Intervención tardía por pozo PDP',120000),
      uplift:pct('Oil gain at limit|Aumento de aceite al límite',35,500),reduce:pct('Water cost reduction at limit|Reducción de costo de agua al límite',50)
    }],
    ['Valuation|Valoración',{
      bid:usd('Test purchase price|Precio de compra evaluado',9250000),discount:pct('Annual hurdle rate|Tasa mínima anual',12,150),
      rateRisk:pct('Rate half-range ±|Variación de caudal ±',20,90),costRisk:pct('Cost half-range ±|Variación de costos ±',15,90),
      trials:count('Monte Carlo draws|Simulaciones Monte Carlo',400,2000,100),seed:count('Random seed|Semilla aleatoria',5016,2147483647,1)
    }],
    ['Bid & audit|Oferta y auditoría',{haircut:pct('Bid discount to value|Descuento de oferta sobre valor',20)}]
  ];
  const fields=Object.assign({},...groups.map(g=>g[1]));
  const defaults=()=>Object.fromEntries(Object.entries(fields).map(([k,a])=>[k,a[2]]));
  const days=365.25/12;
  function validate(a) {
    requireValue(a.gor!=='','Gas is unknown in the applied month. Enter a forecast GOR explicitly.|Se desconoce el gas del mes aplicado. Introduzca una RGA para el pronóstico.');
    for(const [key,[label,u,,min,max]] of Object.entries(fields)){
      const v=a[key];
      if(u==='text') requireValue(typeof v==='string' && v.length<=350000,'Check table length.|Revise la longitud de la tabla.');
      else requireValue(Number.isFinite(v) && v>=min && v<=max && (u!==''||key==='b'||Number.isInteger(v)),
        label.split('|')[0]+' is outside its limits or count is fractional.|'+label.split('|')[1]+' está fuera de los límites o la cantidad es fraccionaria.');
    }
    requireValue(a.wi>0 && a.nri<=a.wi && a.sev+a.adval<100 && (a.nri>0||a.royalty<100),
      'Check WI, NRI and total tax rate.|Revise la participación de trabajo, la participación neta y los impuestos.');
    requireValue(a.high>=a.base && a.base>=a.low && a.highGas>=a.baseGas && a.baseGas>=a.lowGas,
      'Order each price deck from low to high.|Ordene los precios de menor a mayor.');
    requireValue(!a.b || a.terminal<=a.decline,'Terminal decline exceeds initial decline.|La declinación terminal supera a la inicial.');
    requireValue((!a.restarts||a.restartMonth<=a.horizon)&&(!a.newWells||a.newMonth<=a.horizon),
      'Move project starts inside the forecast or set their counts to zero.|Ajuste los inicios al horizonte o use cantidades cero.');
  }
  const badTable='Use unique YYYY-MM rows with numeric amounts and no thousands separators.|Use filas AAAA-MM únicas con importes numéricos sin separador de miles.';
  function parse(text, expense=false){
    const out=[],seen=new Set();
    for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
      if(!line.trim()) continue;
      const [month,...rest]=line.split(/[,;\t]/).map(x=>x.trim());
      if(!out.length && /^(month|mes|yyyy-mm|aaaa-mm)$/i.test(month)) continue;
      requireValue(/^(19|20|21)\d\d-(0[1-9]|1[012])$/.test(month)&&!seen.has(month)&&out.length<3600&&
        (expense?rest.length===1:[1,3,4].includes(rest.length))&&rest.every((x,i)=>(i===1 && x==='') || /^\d+(?:\.\d+)?$/.test(x)&&+x<=1e14),badTable);
      seen.add(month);
      const [y,m]=month.split('-').map(Number),full=new Date(Date.UTC(y,m,0)).getUTCDate();
      const [oil,gas=null,water=null,n=full]=rest.map(x=>x===''?null:Number(x));
      requireValue(Number.isInteger(n)&&n>=1&&n<=full,badTable);
      out.push({month,index:y*12+m,full,days:n,oil,gas,water});
    }
    return out.sort((a,b)=>a.index-b.index);
  }
  function qc(a){
    const history=parse(a.history),los=parse(a.los,true),flags=[];
    requireValue(history.length,'Enter monthly history or load field data.|Ingrese un historial mensual o cargue datos del campo.');
    for(const [list,name] of [[history,'Production|Producción'],[los,'LOS|LOS']]){
      list.forEach((r,i)=>{
        const last=list[i-1], id=name.split('|');
        if(r.days<r.full)flags.push(r.month+' partial coverage|'+r.month+' cobertura parcial');
        if(r.gas===null && list===history) flags.push(r.water===null?r.month+' oil only|'+r.month+' solo aceite':
          r.month+' incomplete gas|'+r.month+' gas incompleto');
        if(!last)return;
        const gap=r.index-last.index-1, prior=last.oil/last.days, current=r.oil/r.days;
        if(gap)flags.push(`${id[0]} · ${gap} missing before ${r.month}|${id[1]} · faltan ${gap} meses antes de ${r.month}`);
        if(!prior?current>0:Math.abs(current/prior-1)*100>a.jump)
          flags.push(`${r.month} · ${id[0]} jump|${r.month} · salto de ${id[1]}`);
      });
    }
    const latest=history.at(-1), current=los.find(x=>x.month===latest.month);
    if(!current)flags.push('No matching final LOS month.|Falta el último mes de gastos.');
    return {flags,latest,expense:current?.oil??null,months:history.length};
  }
  // Only aggregate the daily records supplied to this function. A missing day
  // is not a zero and cannot be used as a denominator for a measured rate.
  function aggregate(rows){
    const monthly=new Map();
    for(const {day,oil,gas,water} of rows){
      const m=day?.slice(0,7);
      requireValue(/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day&&
        [oil,water].every(x=>x!=null && x!=='' && Number.isFinite(+x) && +x>=0) &&
        (gas==null||gas===''||Number.isFinite(+gas) && +gas>=0),badTable);
      const rec=monthly.get(m)||{days:new Set(),v:[0,0,0]};
      rec.days.add(day);
      // Any missing constituent makes the whole monthly gas sum unknown.
      rec.v[0]+=+oil;
      rec.v[1]=rec.v[1]===null || gas==null || gas==='' ? null : rec.v[1]+(+gas);
      rec.v[2]+=+water;
      monthly.set(m,rec);
    }
    requireValue(monthly.size>0,'No daily production in this period.|Sin producción diaria en el período.');
    return [...monthly.keys()].sort().map(m=>{
      const r=monthly.get(m);return [m,...r.v.map(v=>v===null?'':+v.toFixed(7)),r.days.size].join(',');
    }).join('\n');
  }
  function osdu(records){
    const error='Use Oil Pixels v1 or v2 daily JSON with original keys, one field and unique well dates. Only v2 permits null gas.|Use JSON diario de Oil Pixels v1 o v2 con claves originales, un solo campo y fechas únicas por pozo. Solo v2 admite gas nulo.';
    requireValue(Array.isArray(records)&&records.length>0,error);
    const field=records[0]?.data?.FieldID, seen=new Set(), wells=new Set();
    const daily=records.map(r=>{
      const d=r?.data, u=d?.Units;
      requireValue(typeof field==='string'&&field&&d?.FieldID===field&&typeof d.WellID==='string'&&d.WellID&&
        [1,2].includes(d.MappingVersion)&&[d.OilVolume,d.WaterVolume].every(Number.isFinite)&&
        (Number.isFinite(d.GasVolume) || d.MappingVersion===2 && d.GasVolume===null),error);
      const id=JSON.stringify([d.WellID,d.ReportDate]);requireValue(!seen.has(id),error);seen.add(id);wells.add(d.WellID);
      const metric=u?.OilVolume==='m³'&&u.WaterVolume==='m³'&&u.GasVolume==='Sm³';
      requireValue(metric||(u?.OilVolume==='STB'&&u.WaterVolume==='bbl'&&u.GasVolume==='Mscf'),error);
      return {day:d.ReportDate,oil:d.OilVolume/(metric?0.158987294928:1),water:d.WaterVolume/(metric?0.158987294928:1),gas:d.GasVolume===null?null:d.GasVolume/(metric?28.316846592:1)};
    });
    return {history:aggregate(daily),field,wells:wells.size};
  }
  function inspectLAS(text){
    const m=text.match(/^\s*~C[^\n]*\n([\s\S]*?)^\s*~/im);
    const curves=(m?.[1]||'').split(/\r?\n/).map(line=>line.match(/^\s*([^#~.\s]+)\s*\.([^\s:]*)/)).filter(Boolean).map(x=>x[1]+'.'+x[2]);
    requireValue(curves.length>=2 && curves.length<=1000 && /^\s*~A/im.test(text),'Missing LAS curve or data section.|Falta sección de curvas o datos LAS.');
    return {curves,duplicates:curves.length-new Set(curves.map(x=>x.split('.')[0].toLowerCase())).size};
  }
  // Arps oil rate in STB/d. Match slope continuously at the terminal decline.
  function decline(a,t){
    const d=a.decline/100,b=a.b,end=a.terminal/100;
    if(!d||!b)return Math.exp(-d*t);
    const cross=end ? (1/end-1/d)/b : Infinity;
    return Math.exp(-Math.log1p(b*d*Math.min(t,cross))/b-end*Math.max(0,t-cross));
  }
  const interest=a=>a.nri?a.nri/100:a.wi/100*(1-a.royalty/100);
  const cashRow=m=>({month:m,oil:0,water:0,gas:0,revenue:0,royalties:0,taxes:0,loe:0,disposal:0,capex:0,aro:0,operating:0,cash:0});
  // Costs are gross per attempt except success-only tie-ins. PDNP failures
  // retain an existing abandonment liability. Failed PUD dry costs include closure.
  function value(a,{oil=a.base,gas=a.baseGas,rate=1,cost=1,success,detail=false,eor=false}={}){
    const wi=a.wi/100,nri=interest(a),tax=(a.adval+a.sev)/100,gr=a.gor/1000;
    const led=detail?Array.from({length:a.horizon+1},(_,m)=>cashRow(m)):null;
    const pdp=a.cap?Math.min(a.oil/a.wells*rate,a.cap):a.oil/a.wells*rate;
    const deck=oil-a.basis+(gas-a.gasBasis)*gr;
    const groups=[
      ['PDP',a.wells,pdp,1,a.wells,0],['PDNP',a.restarts,a.restartOil*rate,a.restartMonth,success?.[0]??a.restarts*a.restartPos/100,a.restartCost],
      ['PUD',a.newWells,a.newOil*rate,a.newMonth,success?.[1]??a.newWells*a.newPos/100,a.dc]];
    let pv=0,pv10=0,pvAro=0;
    const streams=[];
    for(const [name,n,q,start,count,capex] of groups){
      const existing=name!=='PUD';
      let part=0,vol=0,limit=null,boost=false,threshold=null;
      function post(m,v,category){
        const df=(1+a.discount/100)**(-m/12);
        part+=v*df;pv+=v*df;pv10+=v*1.1**(-m/12);
        if(category==='aro')pvAro-=v*df;
        if(led){led[m].cash+=v;led[m][category]+=category==='operating'?v:-v;}
      }
      if(n){
        post(start-1,-(n*capex+(existing?0:count*a.tie))*wi*cost,'capex');
        if(name==='PDNP')post(start,-(n-count)*wi*a.aro*cost,'aro');
      }
      if(count)for(let m=start;m<=a.horizon;m++){
        const age=(m-start+0.5)/12, wc=Math.min(0.999,(a.wc+a.growth*age)/100),wor=wc/(1-wc);
        const o=q*decline(a,age)*days;
        const fixed=a.fixed*wi*cost;
        const variable=boosted=>wi*cost*(a.variable*(1+wor)+a.disposal*wor*(boosted?1-a.reduce/100:1)+a.gasCost*gr);
        const unit=nri*(deck-Math.max(0,deck)*tax);
        if(!boost && eor && name==='PDP' && o*(unit-variable(false))<=fixed && o*(1+a.uplift/100)*(unit-variable(true))>fixed){
          boost=true;
          post(m-1,-count*wi*a.eor*cost,'capex');
        }
        const qo=o*(boost?1+a.uplift/100:1),net=unit-variable(boost);
        if(m===start)threshold=net>0 ? fixed/(days*net) : null;
        if(qo*net<=fixed){
          limit=m;
          post(m,-count*wi*a.aro*cost,'aro');
          break;
        }
        const production=qo*count;
        post(m,(qo*net-fixed)*count,'operating');
        vol+=production*(1+gr/6);
        if(led){
          const r=led[m];
          r.oil+=production;r.gas+=production*gr;r.water+=production*wor;
          r.revenue+=production*deck*nri;r.royalties+=production*deck*(wi-nri);
          r.taxes+=production*Math.max(0,deck)*nri*tax;
          r.loe+=fixed*count+production*variable(boost);
          r.disposal+=production*wor*a.disposal*cost*wi*(boost?1-a.reduce/100:1);
        }
        if(m===a.horizon)post(m,-count*wi*a.aro*cost,'aro');
      }
      streams.push({name,count,part,vol,limit,threshold,boost});
    }
    return {pv,pv10,pvAro,streams,led,initial:pdp*a.wells};
  }

  const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0);
  // Report an annualized root only when the monthly series brackets one
  // distinct sign crossing within the documented annual return interval.
  function irr(cash){
    if(cash[0]>=0||!cash.some(x=>x>0))return null;
    const npv=r=>cash.reduceRight((v,x)=>x+v/Math.exp(r/12),0);
    let lo=Math.log(0.05), prev=npv(lo);
    const roots=[];
    for(let i=1;i<=240;i++){
      let hi=Math.log(0.05)+i*Math.log(220)/240;
      const next=npv(hi),left=hi;
      if(next===0)roots.push(hi);
      else if(prev*next<0){
        for(let j=0;j<65;j++){
          const mid=(lo+hi)/2;
          if(npv(mid)*prev>0)lo=mid;else hi=mid;
        }
        roots.push((lo+hi)/2);
      }
      prev=next;lo=left;
    }
    return roots.length===1?Math.expm1(roots[0])*100:null;
  }
  // Seeded sampling is for repeatable scenario comparison, not cryptography.
  // Correlate the price decks perfectly and sample cost/rate independently.
  function simulate(a){
    let state=a.seed;
    function draw(){
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      return state/4294967296;
    }
    function triangular(lo,mode,hi,u){
      if(hi===lo)return lo;
      return u<(mode-lo)/(hi-lo) ? lo+Math.sqrt(u*(hi-lo)*(mode-lo)) : hi-Math.sqrt((1-u)*(hi-lo)*(hi-mode));
    }
    const hits=(n,p)=>{let count=0;for(let i=0;i<n;i++)if(draw()<p/100)count++;return count;};
    const values=[];
    for(let i=0;i<a.trials;i++){
      const u=draw(),oil=triangular(a.low,a.base,a.high,u),gas=triangular(a.lowGas,a.baseGas,a.highGas,u);
      const rate=1+(2*draw()-1)*a.rateRisk/100,cost=1+(2*draw()-1)*a.costRisk/100;
      const res=value(a,{oil,gas,rate,cost,success:[hits(a.restarts,a.restartPos),hits(a.newWells,a.newPos)]});
      values.push(Math.max(0,res.pv)*(1-a.haircut/100));
    }
    values.sort((a,b)=>a-b);
    const at=q=>values[Math.round((values.length-1)*q)];
    return {p90:at(0.1),p50:at(0.5),p10:at(0.9),trials:a.trials};
  }
  function run(a){
    validate(a);
    const quality=qc(a),nri=interest(a),wi=a.wi/100;
    const base=value(a,{detail:true}), {led,streams}=base;
    const limit=Math.max(0,base.pv),bid=limit*(1-a.haircut/100);
    let total=0,returned=0,invested=a.bid,deficit=-1;
    led.forEach(r=>{
      r.buy=r.month?0:a.bid;
      r.net=r.cash-r.buy;
      r.netBoe=nri*(r.oil+r.gas/6);
      r.pv=r.net/(1+a.discount/100)**(r.month/12);
      total+=r.net;
      r.cumulative=total;
      if(total<0)deficit=r.month;
      returned+=r.operating;invested+=r.capex+r.aro;
    });
    const boe=sum(led,r=>r.netBoe),flow=base.initial*(1+a.gor/6000)*nri;
    const price=p=>value(a,{oil:p}).pv-a.bid;
    let low=0,high=1000,breakeven=null;
    if(price(0)>=0)breakeven=0;
    else if(price(high)>=0){
      for(let i=0;i<40;i++){const mid=(low+high)/2;if(price(mid)<0)low=mid;else high=mid;}
      breakeven=high;
    }
    const cases=[
      ['oil',{oil:a.low},{oil:a.high}],['gas',{gas:a.lowGas},{gas:a.highGas}],
      ['rate',{rate:1-a.rateRisk/100},{rate:1+a.rateRisk/100}],
      ['cost',{cost:1+a.costRisk/100},{cost:1-a.costRisk/100}],
      ['upside',{success:[0,0]},{success:[a.restarts,a.newWells]}]
    ].map(([id,lo,hi])=>({id,lo:value(a,lo).pv-base.pv,hi:value(a,hi).pv-base.pv}))
      .sort((a,b)=>Math.abs(b.hi-b.lo)-Math.abs(a.hi-a.lo));
    const emv=a.resource*a.pos/100-a.dry*(1-a.pos/100);
    const last=quality.latest;
    const pad=[];
    // Compare mutually exclusive pad sizes with the entered cost per well.
    for(const n of new Set([0,Math.floor(a.newWells/2),a.newWells])){
      const amount=value({...a,newWells:n}).pv;
      pad.push({n,amount});
    }
    return {
      quality,nri,royalty:1-nri/wi,base,limit,bid,low:value(a,{oil:a.low,gas:a.lowGas}).pv,
      high:value(a,{oil:a.high,gas:a.highGas}).pv,npv:base.pv-a.bid,irr:irr(led.map(r=>r.net)),
      payout:deficit===a.horizon?null:deficit+1,dpi:invested?returned/invested:null,flow,
      flowing:flow?a.bid/flow:null,coverage:bid>0?100*streams[0].part/bid:null,
      breakeven,boe,netback:boe?returned/boe:null,loe:boe?sum(led,r=>r.loe)/boe:null,
      perFoot:a.dc/a.length,eur:streams[2].count?streams[2].vol/streams[2].count:null,
      fd:streams[2].vol?(a.dc*a.newWells+a.tie*streams[2].count)*wi/(streams[2].vol*nri):null,
      pad,best:pad.reduce((best,r)=>r.amount>best.amount?r:best).n,
      gain:value(a,{eor:true}).pv-base.pv,emv,dryRisk:a.dry*(1-a.pos/100),
      option:Math.max(0,a.pos*a.resource/100-a.appraise)-Math.max(0,emv),
      observed:quality.expense===null?null:quality.expense*wi,
      latest:last.oil/last.days,
      cases,range:simulate(a)
    };
  }
  // Hash canonical JSON so key order in an exchanged file has no effect.
  // The hash detects accidental changes. It is not proof of publisher identity.
  function canonical(value){
    if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
    if(value && typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
    requireValue(value!==undefined && (typeof value!=='number'||Number.isFinite(value)),'Incomplete run.|Cálculo incompleto.');
    return JSON.stringify(value);
  }
  async function sha(data){
    const subtle=globalThis.crypto?.subtle;
    requireValue(subtle,'Open Oil Pixels over HTTPS or localhost to create verified reports.|Abra Oil Pixels por HTTPS o localhost para generar informes verificables.');
    const bytes=typeof data==='string'?new TextEncoder().encode(data):data;
    const digest=await subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function pack(a,asset,refs,display='FIELD'){
    requireValue(typeof asset==='string'&&asset.trim().length>0&&asset.length<=140 && ['FIELD','METRIC'].includes(display),
      'Give this asset a name.|Asigne un nombre al activo.');
    // Copy before the first asynchronous hash so edits cannot mix revisions.
    const snapshot=JSON.parse(canonical({version,asset,units:'FIELD',currency:'USD',refs,inputs:a,
      basis:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v[1]]))}));
    const results=run(snapshot.inputs);
    const run_id=await sha(canonical(snapshot));
    const report={run_id,snapshot,display,results,tearSheet:{asset,modelBidUSD:results.bid,walkAwayUSD:results.limit,
      pdpCoveragePct:results.coverage,rangeUSD:results.range,reviewFlags:results.quality.flags}};
    return {...report,sha256:await sha(canonical(report))};
  }
  async function verify(data){
    const {sha256,...report}=data??{};
    const s=report.snapshot;
    const error='Invalid or altered acquisition package. Check the version, hash and calculations.|Paquete de adquisición inválido o modificado. Verifique versión, huella y cálculos.';
    requireValue(s?.version===version && s.refs && typeof s.refs==='object' && !Array.isArray(s.refs) && await sha(canonical(report))===sha256,error);
    // A matching digest does not imply the source is trusted. Validate any
    // imported reference used by the inventory view before reopening it.
    const las=s.refs.las;
    if(las!=null)requireValue(typeof las.name==='string' && Array.isArray(las.curves) &&
      las.curves.length>=2 && las.curves.length<=1000 && las.curves.every(c=>typeof c==='string') &&
      Number.isInteger(las.duplicates) && las.duplicates>=0 && las.duplicates<las.curves.length,error);
    const next=await pack(s.inputs,s.asset,s.refs,report.display);
    requireValue(next.sha256===sha256,error);
    return next;
  }
  return {groups,fields,defaults,validate,parse,qc,aggregate,osdu,inspectLAS,decline,interest,value,irr,simulate,run,canonical,sha,pack,verify};
})();
if(typeof module!=='undefined')module.exports=OilAcquisition;


/* Keep unsaved calculations available while comparing them with PTA, nodal
 * and JV runs. No local storage. Leave all data behind on sign-out. */
const acquisitionDrafts=new Map();
if(typeof document!=='undefined')document.addEventListener('sf:logout',()=>acquisitionDrafts.clear());

function openEconomics(){
  const A=OilAcquisition,{groups}=A,{t,num,convert,form,watch}=Study;
  const content=$('#content'),key=String(db?.field||'example');
  const fresh=()=>({asset:'Delta · 01',data:A.defaults(),refs:{origin:'Synthetic example'},stage:0});
  const draft=acquisitionDrafts.get(key)||fresh();
  acquisitionDrafts.set(key,draft);
  let stage=draft.stage,shown=!!window.sfUnits.metric,revision=0,packet=null;
  const u=(x,unit='')=>x===null?'—':num(convert(unit).show(x))+' '+convert(unit).label;
  const money=x=>x===null?'—':new Intl.NumberFormat(document.documentElement.lang==='es'?'es-MX':'en-US',
    {style:'currency',currency:'USD',maximumFractionDigits:0}).format(x);
  const button=(id,label,primary='')=>`<button type="button" data-eco="${id}" class="${primary}">${t(label)}</button>`;
  const h2=s=>'<h2>'+t(s)+'</h2>', hint=s=>'<p>'+t(s)+'</p>';
  const list=rows=>rows.map(([name,x,unit=''])=>`<div class="study-row"><span>${t(name)}</span><b>${esc(unit==='USD'?money(x):u(x,unit))}</b></div>`).join('');
  const get=s=>content.querySelector(s);
  const units=()=>shown?'METRIC':'FIELD';
  const guidance=[
    'Load monthly totals or use daily reports from the visible field period. The latest reported month sets time zero. Apply its rates explicitly. CSV and TSV use fixed column units. LOS is optional.|Cargue totales mensuales o informes diarios del período visible. El último mes es el origen del pronóstico. Aplique sus caudales explícitamente. CSV y TSV usan unidades fijas por columna. El estado de gastos es opcional.',
    'PDP is the producing base. PDNP restarts and PUD infill have separate probabilities and timing. Exploration is an independent option excluded from the acquisition price.|PDP es la base productora. Las reactivaciones PDNP y los pozos PUD tienen probabilidades y fechas distintas. La exploración es independiente del precio de adquisición.',
    'Arps uses annual nominal decline. Select exponential with b = 0, hyperbolic with b > 0, or modified hyperbolic with a positive terminal decline. Confirm any imported nodal and test runs apply to this asset.|Arps usa declinación nominal anual. Use b = 0 para exponencial, b > 0 para hiperbólica o añada declinación terminal positiva para hiperbólica modificada. Confirme que el análisis nodal y la prueba corresponden al activo.',
    'Three constant price decks in USD. Costs follow WI. Positive NRI overrides the royalty input. Taxes use positive net-interest revenue. No income tax or jurisdiction-specific rules.|Tres escenarios de precios constantes en USD. Los costos siguen la participación de trabajo. Una participación neta positiva sustituye la regalía. Los impuestos usan ingreso neto positivo. Se excluyen impuesto sobre renta y normas locales.',
    'Gross costs enter before WI. Each cohort retires at its first nonpositive operating month, otherwise at horizon. The independent late-life case adds an intervention only if it restores operating margin.|Costos brutos antes de aplicar participación. Cada grupo se abandona al primer mes con margen operativo no positivo o al final del horizonte. El escenario tardío agrega una intervención solo si restaura el margen.',
    'Annual discounting of month-end cash flows. Differentiate test-bid returns from unlevered asset value. The sample prices and costs are editable assumptions.|Descuento anual de flujos al final de cada mes. Distinga el retorno de la compra evaluada del valor del activo sin deuda. Los precios y costos son supuestos editables.',
    'The model bid is a discounted fraction of nonnegative risked value. P90 is the low estimate under the exceedance convention. Export the full audit file for replay.|La oferta del modelo descuenta una fracción del valor esperado no negativo. P90 es la estimación baja según la convención de excedencia. Exporte la auditoría completa para reproducirla.'
  ];
  function files(){
    const source=draft.refs;
    const file=(id,name,accept)=>`<label>${t(name)}<input type="file" data-source="${id}" accept="${accept}"></label>`;
    return `<div class="eco-imports">
      ${file('history','Production CSV, TSV or daily JSON|Producción CSV, TSV o JSON diario','.csv,.tsv,.txt,.json')}
      ${file('los','Operating statement CSV or TSV|Estado de gastos CSV o TSV','.csv,.tsv,.txt')}
      ${file('las','LAS curve inventory|Inventario de curvas LAS','.las')}
      ${file('audit','Verify and reopen audit JSON|Verificar y abrir auditoría JSON','.json')}</div>
      <small>${esc(source.origin||'')} · ${esc(source.los?.name||'')}</small>
      ${source.las?`<div class="eco-note">${esc(source.las.name)} · ${source.las.curves.length} ${t('curves|curvas')} · ${esc(source.las.duplicates)} ${t('duplicates|duplicadas')}<br>${esc(source.las.curves.slice(0,14).join(', '))}</div>`:''}`;
  }
  function draw(){
    shown=!!window.sfUnits.metric;draft.stage=stage;
    const [name,inputs]=groups[stage];
    content.innerHTML=heading('',t('Asset acquisition · private scenario in this tab · USD|Adquisición de activos · escenario privado en esta pestaña · USD'))+
    `<div class="study eco" translate="no">
      <div class="eco-nav" role="group" aria-label="${t('Acquisition stages|Etapas de adquisición')}">
      ${groups.map(([title],i)=>`<button data-eco="stage${i}" aria-pressed="${stage===i}"><small>0${i+1}</small>${t(title)}</button>`).join('')}</div>
      <div class="eco-head"><div><small>${t('UNDERWRITING CASE|CASO DE EVALUACIÓN')}</small>
      <h2>${esc(draft.asset)}</h2></div><div class="line wrap">${button('reset','Example|Ejemplo')}${button('stage6','Tear sheet|Ficha de adquisición')}</div></div>
      <div class="study-grid">
      <form id="eco-form" class="card study-box">
        <small>0${stage+1} / 07 · ${units()}</small>${h2(name)}${hint(guidance[stage])}
        ${stage===0?`<label>${t('Asset / case name|Activo / nombre del caso')}<input id="eco-asset" maxlength="140" value="${esc(draft.asset)}" required></label>
        <div class="line wrap">${button('field','Use field history|Usar historial del campo')}${button('latest','Apply latest rates|Aplicar últimos caudales')}</div>
        ${files()}`:''}
        ${stage===2?`<div class="line wrap">${button('nodal','Use latest nodal cap|Usar último límite nodal')}${button('pta','Compare PTA test|Comparar prueba PTA')}</div>`:''}
        ${stage===3?`<div class="line wrap">${button('jv','Import partner WI, NRI and ARO|Importar participación y abandono del socio')}</div>`:''}
        <div class="study-fields">${form(inputs,draft.data)}</div>
        <div class="line wrap">${stage?button('stage'+(stage-1),'Back|Atrás'):''}
          <button class="primary">${t('Recalculate|Recalcular')}</button>
          ${stage<6?button('stage'+(stage+1),'Next →|Siguiente →'):''}</div>
        <p role="alert" id="eco-error" hidden></p>
        <small>${t('Illustrative valuation only. Validate inputs with qualified reviewers. No investment advice.|Valoración ilustrativa. Valide los datos con profesionales. No constituye asesoría de inversión.')}</small>
      </form><div id="eco-result" aria-live="polite"></div></div></div>`;
    const el=get('#eco-form');
    if(stage===0)el.elements.los.required=false;
    el.oninput=e=>{
      if(e.target.type==='file')return;
      capture();
      if(['history','los'].includes(e.target.name)){
        delete draft.refs[e.target.name];
        if(e.target.name==='history')draft.refs.origin='Manual';
      }
      dirty();
    };
    el.onsubmit=e=>{e.preventDefault();capture();calculate();};
    get('.eco').onclick=e=>{
      const b=e.target.closest('button[data-eco]');
      if(!b)return;
      try{capture();act(b.dataset.eco);}catch(err){fail(err);}
    };
    for(const input of content.querySelectorAll('[data-source]'))input.onchange=()=>load(input);
    calculate();
  }
  function capture(){
    const el=get('#eco-form');
    if(!el)return;
    for(const [k,[,unit]] of Object.entries(groups[stage][1])){
      const input=el.elements.namedItem(k),v=input.value;
      draft.data[k]=unit==='text'||v===''?v:v===input.dataset.shown?+input.dataset.original:convert(unit,shown).base(+v);
    }
    if(get('#eco-asset'))draft.asset=get('#eco-asset').value;
  }
  function dirty(){
    packet=null;++revision;
    get('#eco-error').hidden=true;
    get('#eco-result').innerHTML='<div class="study-box card">'+hint('Inputs changed. Recalculate to refresh this case.|Datos modificados. Recalcule para actualizar el caso.')+'</div>';
  }
  function fail(e){
    const issue=get('#eco-error');
    if(issue){issue.hidden=false;issue.textContent=t(e.message);}
  }
  async function load(input){
    const file=input.files[0],id=input.dataset.source;
    if(!file)return;
    const token=++revision;
    try {
      if(file.size>12*1024*1024)throw Error('Choose a file up to 12 MiB.|Elija un archivo de hasta 12 MiB.');
      const bytes=await file.arrayBuffer(),text=new TextDecoder().decode(bytes);
      if(token!==revision||!input.isConnected)return;
      if(id==='audit'){
        const run=await A.verify(JSON.parse(text));
        if(token!==revision||!input.isConnected)return;
        const {inputs,asset,refs}=run.snapshot;
        Object.assign(draft,{asset,refs,data:inputs});
        stage=6;
        toast(t('Audit verified and recomputed|Auditoría verificada y recalculada'));
      }else{
        const ref={name:file.name,sha256:globalThis.crypto?.subtle?await A.sha(bytes):null};
        if(token!==revision||!input.isConnected)return;
        if(id==='las')draft.refs.las={...ref,...A.inspectLAS(text)};
        else {
          let data=text;
          if(id==='history' && file.name.toLowerCase().endsWith('.json')){
            const result=A.osdu(JSON.parse(text));
            data=result.history;ref.field=result.field;ref.wells=result.wells;
          }
          if(!A.parse(data,id==='los').length)throw Error('No monthly records.|No hay registros mensuales.');
          draft.data[id]=data;
          if(id==='history'){
            draft.refs.origin=file.name;
            draft.data.los='';delete draft.refs.los;
          }
          draft.refs[id]=ref;
        }
      }
      draw();
    }catch(e){
      if(token===revision && input.isConnected){
        input.value='';fail(e instanceof SyntaxError?Error('Invalid JSON file.|Archivo JSON inválido.'):e);
      }
    }
  }
  const errorNoRun='First complete the source study for this field.|Primero complete el estudio de origen de este campo.';
  function act(id){
    if(id.startsWith('stage'))stage=Number(id.slice(5));
    else if(id==='reset'){
      if(!confirm(t('Replace this case with the example? Export an audit first to keep a copy.|¿Reemplazar este caso con el ejemplo? Exporte la auditoría para conservar una copia.')))return;
      Object.assign(draft,fresh());stage=0;
    }else if(id==='field'){
      const data=A.aggregate(db.series);
      draft.data.history=data;draft.data.los='';
      delete draft.refs.los;
      draft.asset=field()?.name||'Field';
      draft.refs.origin=draft.asset+' · '+db.start+' – '+db.end;
      draft.refs.history={field:db.field,from:db.start,end:db.end,days:db.series.length,wells:db.wells.length,
        incomplete:db.series.filter(x=>x.reports<db.wells.length).length};
    }else if(id==='latest'){
      const {latest}=A.qc(draft.data);
      if(!latest.oil)throw Error('Choose a month with positive oil for the oil-led forecast.|Elija un mes con aceite positivo para el pronóstico.');
      draft.data.oil=latest.oil/latest.days;
      // Never carry a synthetic or previous gas rate into a newly
      // imported month with incomplete reporting.
      draft.data.gor=latest.gas===null?'':latest.gas*1000/latest.oil;
      if(latest.water!==null)draft.data.wc=100*latest.water/(latest.water+latest.oil);
      draft.refs.appliedMonth=latest.month;
      stage=latest.gas===null?2:1;
    }else if(id==='nodal'||id==='pta'){
      const r=window.opLatest?.(id);
      const q=id==='nodal'?r?.outputs?.metrics?.find(m=>m.label==='Balanced oil rate')?.value:r?.inputs?.q;
      if(!Number.isFinite(q)||q<=0||r.units!=='FIELD')throw Error(errorNoRun);
      draft.data[id==='nodal'?'cap':'test']=q;
      draft.refs[id]={run_id:r.run_id,q,field:r.field_id,units:'STB/d'};
      if(id==='pta')Object.assign(draft.refs.pta,{k:r.outputs.k,family:r.outputs.family,rmse:r.outputs.rmse});
    }else if(id==='jv'){
      const r=window.opJV?.()||window.opLatest?.('jv');
      if(!r||!(r.nri>0)||r.wi<r.nri)throw Error('Send a partner with positive NRI from Enterprise first.|Primero envíe desde Empresa un socio con participación neta positiva.');
      Object.assign(draft.data,{wi:r.wi,nri:r.nri,royalty:100*(1-r.nri/r.wi)});
      if(Number.isFinite(r.aro))draft.data.aro=r.aro;
      draft.refs.jv=r;
    }else if(packet && ['json','csv','print'].includes(id)){
      const name='Oil-Pixels-Acquisition-'+packet.run_id.slice(0,12);
      if(id==='json')opSave(name+'.json',packet);
      if(id==='csv'){
        const rows=packet.results.base.led.map(r=>({run_id:packet.run_id,units:'FIELD_USD',...r}));
        csv(name,rows,Object.keys(rows[0]));
      }
      if(id==='print')window.print();
      return;
    }else return;
    draw();
  }

  function report(r,a){
    const {base,quality,range}=r,pdp=base.streams[0],jv=draft.refs.jv;
    const card=s=>'<section class="card study-box">'+s+'</section>';
    const metrics=rows=>`<div class="eco-kpis">${rows.map(([k,v])=>`<div><small>${t(k)}</small><b>${esc(money(v))}</b></div>`).join('')}</div>`;
    const plot=(title)=>h2(title)+'<div class="chart" id="eco-plot"></div>';
    let out='';
    if(stage===0){
      out=card(h2('Data quality|Calidad de datos')+
        list([['Months|Meses',quality.months],['Last reported rate|Último caudal reportado',r.latest,'STB/d'],
          ['PDP start rate|Caudal inicial PDP',a.oil,'STB/d'],['Last gross lease statement|Último gasto bruto',quality.expense,'USD'],
          ['Review flags|Avisos de revisión',quality.flags.length]])+
        `<div class="eco-flags">${quality.flags.slice(0,25).map(s=>`<p>${t(s)}</p>`).join('')}</div>`+
        (draft.refs.history?.incomplete?hint('Some field dates omit wells. Verify the reporting population before using rates.|Faltan pozos en algunas fechas. Verifique la población antes de usar los caudales.'):'')+
        hint('Applying oil-only rates keeps the water cut and clears GOR. Enter a forecast GOR if gas is unknown. Daily JSON accepts original Oil Pixels v1 or v2 keys. Only v2 permits null gas. LAS inventory lists curves and duplicate mnemonics only.|Al aplicar caudales de aceite sin gas ni agua, se conserva el corte de agua y se borra la RGA. Introduzca la RGA del pronóstico si desconoce el gas. El JSON diario acepta claves originales de Oil Pixels v1 o v2. Solo v2 admite gas nulo. El inventario LAS solo muestra curvas y nombres duplicados.'))+
        card(plot('Monthly oil history|Historial mensual de aceite'));
    }else if(stage===1){
      out=card(h2('Risked asset values|Valores ponderados por riesgo')+
        list(base.streams.flatMap(s=>[[s.name+' · PV',s.part,'USD'],[s.name+' · '+t('expected wells|pozos esperados'),s.count]]))+
        hint('All workover and drilling attempts incur costs. Tie-ins apply to successful infill wells. The base case uses expected successful counts.|Todos los intentos de intervención y perforación generan costos. Se conectan solo los pozos nuevos exitosos. El caso base usa el número esperado de éxitos.'))+
        card(h2('Exploration option|Opción exploratoria')+list([['Dry-hole exposure|Exposición a pozo seco',r.dryRisk,'USD'],['EMV',r.emv,'USD'],
          ['Incremental appraisal value|Valor incremental de evaluación',r.option,'USD']])+
        hint('Perfect-information appraisal avoids dry-hole loss. A negative incremental value means the test cost outweighs that benefit.|La evaluación con información perfecta evita la pérdida por pozo seco. Un valor incremental negativo indica que el costo supera el beneficio.'));
    }else if(stage===2){
      out=card(plot('Risked oil forecast|Pronóstico ponderado de aceite')+
        list([['Initial capped PDP|PDP inicial limitado',base.initial,'STB/d'],
          ['PDP rate per well|Caudal PDP por pozo',base.initial/a.wells,'STB/d'],
          ['Above test reference per well|Exceso frente a prueba por pozo',a.test?base.initial/a.wells-a.test:null,'STB/d'],
          ['Net remaining production|Producción neta remanente',r.boe,'boe'],
          ['Infill EUR per success to horizon|EUR por éxito hasta el horizonte',r.eur,'boe']])+
        hint('The test rate is a reference, not a deliverability limit. The nodal cap applies to PDP. The oil-led projection uses constant producing GOR and 6 Mscf per boe.|El caudal probado es una referencia. El límite nodal se aplica a PDP. La proyección se basa en aceite con RGA constante y 6 Mscf por boe.')+
        ['pta','nodal'].map(k=>draft.refs[k]?`<small>${k.toUpperCase()} · ${esc(draft.refs[k].run_id)}</small>`:'').join(''))+
        card('<p class="study-equation">q(t) = q₀ (1 + b D t)⁻¹ᐟᵇ<br>q(t) = q₀ exp(−Dt) · b = 0</p>');
    }else if(stage===3){
      out=card(h2('Pre-tax asset present value|Valor presente antes de impuestos sobre renta')+
        metrics([['Low|Bajo',r.low],['Base|Base',base.pv],['High|Alto',r.high]])+
        list([['Net oil price|Precio neto de aceite',a.base-a.basis,'USD/STB'],['Net gas price|Precio neto de gas',a.baseGas-a.gasBasis,'USD/Mscf'],
          ['NRI',100*r.nri,'%'],['Effective burden|Carga efectiva',100*r.royalty,'%'],
          ['Royalties and burdens|Regalías y cargas',base.led.reduce((v,x)=>v+x.royalties,0),'USD'],
          ['Production taxes|Impuestos a la producción',base.led.reduce((v,x)=>v+x.taxes,0),'USD']])+
        (jv?`<p>${esc(jv.partner)} · ${esc(jv.run_id)}</p>`+hint('Check the contributing well count for gross ARO per well. Retirement timing is recalculated here.|Verifique los pozos que contribuyen al abandono bruto medio. Aquí se recalcula la fecha de abandono.'):''));
    }else if(stage===4){
      out=card(h2('Operating limit and abandonment|Límite económico y abandono')+
        list([['Opening oil limit per PDP well|Límite inicial por pozo PDP',pdp.threshold,'STB/d'],['First PDP loss month|Primer mes de pérdida PDP',pdp.limit],
          ['ARO present cost|Costo presente de abandono',base.pvAro,'USD'],['EOR vs. retirement ΔPV|Recuperación mejorada vs. abandono ΔVP',r.gain,'USD'],
          ['Month 1 LOE|Gasto operativo del mes 1',base.led[1].loe,'USD'],['Last LOS at WI|Último gasto a participación',r.observed,'USD'],
          ['Life LOE|Costo de operación',r.loe,'USD/boe'],['Operating netback|Margen operativo',r.netback,'USD/boe']])+
        hint('No loss month means the asset remains productive at forecast end. P&A is still charged. The incremental intervention is excluded from the base bid.|Sin mes de pérdida, el activo sigue produciendo al final. El abandono se carga igualmente. La intervención incremental se excluye de la oferta base.'))+
        card(h2('Development comparison|Comparación de desarrollo')+
        list([['D&C per length|Perforación y terminación por longitud',r.perFoot,'USD/ft'],['Risked F&D cost|Costo de desarrollo ponderado',r.fd,'USD/boe'],
          ...r.pad.map(x=>[`${x.n} ${t('infill wells|pozos nuevos')} · PV`,x.amount,'USD']),
          ['Highest PV · tested infill count|Mayor VP · pozos evaluados',r.best]]));
    }else if(stage===5){
      const labels={oil:'Oil|Aceite',gas:'Gas',rate:'Rate|Caudal',cost:'Cost|Costo',upside:'Success|Éxito'};
      const max=Math.max(1,...r.cases.flatMap(v=>[Math.abs(v.lo),Math.abs(v.hi)]));
      out=card(h2('Test purchase returns|Retorno de compra evaluada')+
        metrics([['Asset PV-10|VP-10 del activo',base.pv10],['NPV after bid|VPN tras oferta',r.npv]])+
        list([['Annual IRR|TIR anual',r.irr,'%'],['Sustained payout month|Mes de recuperación sostenida',r.payout],
          ['DPI',r.dpi,'×'],['Price / flowing boe|Precio por boe diario',r.flowing,'USD/(boe/d)'],
          ['Breakeven oil price|Precio de equilibrio del aceite',r.breakeven,'USD/STB']])+
        hint('A dash indicates no unique bracketed IRR, no sustained payout or no breakeven below USD 1,000 per STB. PV-10 is a scenario measure, separate from reserves reporting.|Un guion indica TIR no única, ausencia de recuperación sostenida o falta de equilibrio por debajo de 1,000 USD/STB. El VP-10 es un indicador de escenario independiente de las reservas.'))+
        card(h2('Sensitivity · change in asset PV|Sensibilidad · cambio del VP')+
        r.cases.map(x=>`<div class="eco-tornado"><strong>${t(labels[x.id])}</strong><span>${money(x.lo)}</span>
          <svg width="100%" height="14" viewBox="-100 0 200 14" preserveAspectRatio="none" aria-hidden="true">
          <rect x="${Math.min(0,100*x.lo/max)}" width="${100*Math.abs(x.lo)/max}" height="14" fill="#cf713a"/>
          <rect x="${Math.min(0,100*x.hi/max)}" width="${100*Math.abs(x.hi)/max}" height="14" fill="#078272"/>
          <path d="M0 0V14" stroke="#1b334a"/></svg><span>${money(x.hi)}</span></div>`).join('')+
        hint('One factor at a time. Left shows the adverse assumption and right the favorable assumption. Signs reflect actual value changes.|Un factor a la vez. A la izquierda se muestra el supuesto adverso y a la derecha el favorable. Los signos reflejan los cambios reales.'))+
        card(plot('Cumulative after purchase|Acumulado después de compra'));
    }else{
      out=card(`<small>OIL PIXELS · ${units()} · USD</small>`+h2('Acquisition Tear Sheet|Ficha de adquisición')+
        `<h3>${esc(draft.asset)} · ${quality.latest.month}</h3>`+
        metrics([['Model bid|Oferta del modelo',r.bid],['Walk-away price|Precio máximo',r.limit]])+
        list([['PDP coverage of model bid|Cobertura PDP de la oferta',r.coverage,'%'],['PDP · PV',pdp.part,'USD'],
          ['Asset PV-10|VP-10 del activo',base.pv10],['P90 · '+t('low|bajo'),range.p90,'USD'],['P50',range.p50,'USD'],
          ['P10 · '+t('high|alto'),range.p10,'USD'],['Review flags|Avisos de revisión',quality.flags.length]])+
        hint('Model scenarios only. Review source coverage, ownership, liabilities and engineering forecasts independently before any decision.|Solo escenarios de modelo. Verifique cobertura, propiedad, pasivos y pronósticos de ingeniería de forma independiente antes de tomar decisiones.')+
        '<div id="eco-audit"></div>');
    }
    return out;
  }
  async function calculate(){
    const id=++revision;
    packet=null;
    const out=get('#eco-result');
    get('#eco-error').hidden=true;
    out.innerHTML='<p>'+t('Computing…|Calculando…')+'</p>';
    try{
      const a=draft.data, secure=!!globalThis.crypto?.subtle;
      const signed=secure?await A.pack(a,draft.asset,draft.refs,units()):null;
      if(id!==revision||!out.isConnected)return;
      const r=signed?.results||A.run(a);
      packet=signed;
      out.innerHTML=report(r,a);
      const target=get('#eco-audit')||out.appendChild(document.createElement('div'));
      target.className='eco-audit';
      if(signed){
        target.innerHTML=`<small>run_id · ${signed.run_id}</small><small>SHA-256 · ${signed.sha256}</small>`+
          (stage===6?`<div class="line wrap">${button('json','Audit JSON|Auditoría JSON','primary')}${button('csv','Cash flows CSV|Flujos CSV')}${button('print','Print / PDF|Imprimir / PDF')}</div>`:'');
      }else target.textContent=t('Use HTTPS or localhost to enable verified exports.|Use HTTPS o localhost para activar las exportaciones verificadas.');
      const el=get('#eco-plot');
      if(el){
        const hist=stage===0,volume=stage===2;
        const unit=convert(hist?'STB':volume?'STB/d':'USD');
        const data=hist?A.parse(a.history).map(row=>[row.index-r.quality.latest.index,unit.show(row.oil)]):
          r.base.led.slice(volume?1:0).map(x=>[x.month,volume?unit.show(x.oil/daysPerMonth):x.cumulative]);
        const label=t(hist?'Oil|Aceite':volume?'Oil rate|Caudal de aceite':'Cash|Flujo');
        if(data.length>1){
          el.redraw=()=>chart(el,[{label,unit:unit.label,color:'#087966',points:data}],{xLabel:t('Month|Mes'),yLabel:unit.label,zero:false});
          el.redraw();
        }else el.textContent=t('Add one more month to plot history.|Añada otro mes para graficar el historial.');
      }
    }catch(err){
      if(id!==revision||!out.isConnected)return;
      packet=null;out.replaceChildren();fail(err);
    }
  }
  const daysPerMonth=365.25/12;
  watch(()=>{capture();draw();});
  draw();
}
