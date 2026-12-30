'use strict';
// Classroom lift models. Inputs and outputs follow Study's declared field
// units. Returned values never write to a field record or operating system.
(() => {
  const items=[];
  const add=(id,day,pages,title,help,equation,inputs,run,ref)=>items.push({id,day,pages,title,help,equation,inputs,run,ref});
  const rate='Liquid rate|Caudal de líquido', gas='Produced gas|Gas producido', oil='Oil rate|Caudal de aceite',
    pressure='Pressure|Presión', speed='Shaft speed|Velocidad del eje', power='Shaft power|Potencia al eje',
    stage='Head per stage|Carga por etapa', stages='Stages|Etapas', head='Head|Carga',
    gravity='Liquid specific gravity|Gravedad específica del líquido', glr='Produced GLR|RGL producida',
    injection='Injected gas|Gas inyectado', depth='True vertical depth|Profundidad vertical verdadera',
    wellhead='Tubing head pressure|Presión en cabeza de tubería', usd='USD',
    hp='Hydraulic power|Potencia hidráulica', gasDensity='Gas density|Densidad del gas',
    gain='Pressure rise|Aumento de presión', time='Elapsed time|Tiempo transcurrido';
  const q=v=>[rate,'bbl/d',v,0.001,1e6], g=v=>[gas,'Mscf/d',v,0,2e6],
    sg=[gravity,'',0.86,0.1,3], d=[depth,'ft',8000,1,60000],
    wh=v=>[wellhead,'psig',v,0,50000], z=['Gas Z factor|Factor Z del gas','',0.93,0.1,3],
    temp=['Mean gas temperature|Temperatura media del gas','°F',140,-150,600],
    gg=['Gas gravity relative to air|Gravedad del gas respecto al aire','',0.7,0.1,3];
  const sq=x=>x*x, area=id=>Math.PI*sq(id/24), ft3=42*231/1728, atm=14.696;
  const sample=(a,b,fn)=>Array.from({length:41},(_,i)=>{const x=a+(b-a)*i/40;return [x,fn(x)];});
  const ok=condition=>condition?'Within screen|Dentro del intervalo':'Outside screen|Fuera del intervalo';
  const span=(n,a,b)=>n>=a && n<=b;
  const check=(test,message)=>{if(!test)throw Error(message);};
  // Validate all table cells before sorting/interpolation. No default zeros
  // for missing data and no extrapolation beyond the submitted test series.
  function table(text,n,ascending=true,minRows=2) {
    const rows=text.trim().split(/\r?\n/).map(line=>line.trim().split(/[,;\t]| +/).map(s=>s.trim()?Number(s):NaN));
    check(span(rows.length,minRows,1000) && rows.every((r,i)=>r.length===n && r.every(x=>Number.isFinite(x) && x>=0 && x<=1e9)
      && (!ascending || i===0 || r[0]>rows[i-1][0])),
      'Check table length, column count and nonnegative numbers. Rate tables must increase without duplicates.|Revise la longitud de la tabla, las columnas y los números no negativos. Los caudales deben aumentar sin duplicados.');
    return rows;
  }

  // Turner field-unit coefficient includes the velocity adjustment. The
  // standard-volume calculation assumes Zsc=1, 60 °F and 14.696 psia.
  add('lift-turner','14','3–4','Liquid loading and velocity string|Carga de líquidos y sarta de velocidad',
    'Compare superficial gas speed in two vertical conduits at the same local pressure and temperature. The droplet screen does not predict slug flow or horizontal transport.|Compare la velocidad superficial del gas en dos conductos verticales a la misma presión y temperatura locales. El modelo de gotas no predice flujo en baches ni transporte horizontal.',
    'ρg = 28.97 γg P / (10.7316 Z Tᴿ)  ·  vc = 1.92 [σ(ρL − ρg)/ρg²]¼  ·  qc = 86.4 A vc P × 519.67 / (14.696 Z Tᴿ)',
    {q:g(800),id:['Tubing ID|Diámetro interior de tubería','in',2.441,0.1,20],
      alt:['Alternative ID|Diámetro interior alternativo','in',1.75,0.1,20],p:[pressure,'psia',500,1,25000],
      temp,z,gg,rho:['Liquid density|Densidad del líquido','lb/ft³',62.4,1,200],
      sigma:['Surface tension|Tensión superficial','dyn/cm',60,0.1,200]},
    ({q,id,alt,p,temp,z,gg,rho,sigma})=>{
      const t=temp+459.67, rg=28.97*gg*p/(10.7316*z*t);
      check(rho>rg,'Liquid density must exceed gas density.|La densidad del líquido debe superar la del gas.');
      const vc=1.92*Math.pow(sigma*(rho-rg)/sq(rg),0.25), factor=86.4*p*519.67/(atm*z*t);
      const crit=diam=>vc*area(diam)*factor;
      return {rows:[[gasDensity,'lb/ft³',rg],['Critical speed|Velocidad crítica','ft/s',vc],
        ['Actual gas speed|Velocidad real del gas','ft/s',q/(area(id)*factor)],
        ['Critical gas rate|Caudal crítico de gas','Mscf/d',crit(id)],
        ['Current rate margin|Margen del caudal actual','Mscf/d',q-crit(id)],
        ['Alternative rate margin|Margen del caudal alternativo','Mscf/d',q-crit(alt)]],
        note:'A negative margin flags possible liquid accumulation. Pressure loss and inflow must be solved separately.|Un margen negativo indica posible acumulación de líquidos. Calcule por separado las pérdidas de presión y la afluencia.',
        plot:['Inside diameter|Diámetro interior','in','Critical gas rate|Caudal crítico de gas','Mscf/d',sample(Math.min(id,alt)*.75,Math.max(id,alt)*1.25,crit)]};
    },'Turner, Hubbard & Dukler, SPE-2198-PA · 1969');

  add('lift-map','14','8, 11–14','Lift envelopes through decline|Intervalos de levantamiento durante la declinación',
    'Compare the supplied Permian screening map now and at a forecast date. Enter independent nominal exponential decline rates for total liquid and produced gas. Multiple methods may overlap.|Compare el mapa de selección del Pérmico al inicio y al final del pronóstico. Introduzca declinaciones exponenciales nominales independientes para el líquido total y el gas producido. Varios métodos pueden coincidir.',
    'QL(t) = QL₀ e^(−DL t)  ·  GLR(t) = 1,000 Qg(t)/QL(t)  ·  QESP,min = 250 + 1,750 GLR/1,500',
    {q:q(1800),g:g(1500),dl:['Liquid decline|Declinación del líquido','%/yr',50,0,200],
      dg:['Gas decline|Declinación del gas','%/yr',35,0,200],months:['Forecast horizon|Horizonte de pronóstico','mo',24,1,240]},
    ({q,g,dl,dg,months})=>{
      const rateAt=m=>q*Math.exp(-dl*m/1200), ratio=m=>1000*g*Math.exp(-dg*m/1200)/rateAt(m);
      function candidates(m) {
        const r=ratio(m), l=rateAt(m), methods=[
          ['ESP',r<1500 && l>250+1750*r/1500],['GL',r>800 && l<=10000],
          ['IGL / PAGL',l<300 && r<5000],['GAPL',l<100 && r<10000],
          ['PL',l>100 && l<300 && r>5000],['SRP',l<400 && r<1200],
          ['JP',l>300 && l<7500 && r<1500],['ESPCP',l>340 && l<1700 && r<1500]];
        return methods.filter(a=>a[1]).map(a=>a[0]).join(', ') || 'No overlap|Sin coincidencias';
      }
      return {rows:[[glr,'scf/bbl',ratio(0)],['Initial candidates|Candidatos iniciales','',candidates(0)],
        ['Forecast liquid|Líquido pronosticado','bbl/d',rateAt(months)],['Forecast GLR|RGL pronosticada','scf/bbl',ratio(months)],
        ['Forecast candidates|Candidatos al final','',candidates(months)]],
        note:'These regional examples omit sand, trajectory, available gas, power, completion geometry and cost.|Estos ejemplos regionales omiten arena, trayectoria, gas disponible, potencia, geometría de la terminación y costo.',
        plot:[time,'mo',glr,'scf/bbl',sample(0,months,ratio)]};
    },'T. McNealy · 26ALCE-P-243-SPE');

  add('lift-affinity','14','20, 24–25','ESP speed and load|Velocidad y carga de la BEC',
    'Compare corresponding best-efficiency points for one impeller diameter, constant density and unchanged efficiency. The well operating point can move differently.|Compare puntos homólogos de máxima eficiencia con el mismo diámetro de impulsor, densidad y eficiencia constantes. El punto de operación del pozo puede cambiar de otra manera.',
    'r = N₂/N₁  ·  Q₂ = rQ₁  ·  ΔP₂ = r²ΔP₁  ·  P₂ = r³P₁  ·  H₂ = 2.309 ΔP₂/SG',
    {q:q(1000),p:[gain,'psi',500,0,50000],hp:[power,'hp',80,.001,1e5],sg,
      n:['Reference speed|Velocidad de referencia','rpm',3000,100,30000],next:['Comparison speed|Velocidad de comparación','rpm',4000,100,30000]},
    ({q,p,hp,sg,n,next})=>{
      const r=next/n;
      return {rows:[[rate,'bbl/d',q*r],[gain,'psi',p*r*r],[head,'ft',2.309*p*r*r/sg],[power,'hp',hp*r**3]],
        plot:[speed,'rpm',power,'hp',sample(.8*Math.min(n,next),1.1*Math.max(n,next),v=>hp*(v/n)**3)]};
    });

  add('lift-hydraulics','14','22–25','Pump power and motor cooling|Potencia de bomba y enfriamiento del motor',
    'Use in-situ liquid volume passing the motor without bypass. Compare a vendor cooling criterion with the annular velocity. This estimate neglects cable area and free gas.|Use volumen de líquido en sitio que pasa por el motor sin derivación. Compare el criterio de enfriamiento del fabricante con la velocidad anular. Se omiten el área del cable y el gas libre.',
    'Q(gpm) = 42 Q(bbl/d) / 1,440  ·  H = 2.309 ΔP / SG  ·  BHP = Q(gpm) H SG / (3,960 η)  ·  v = Q / A',
    {q:q(2400),dp:[gain,'psi',1900,0,50000],sg,eff:['Pump efficiency|Eficiencia de bomba','%',68,1,100],
      bore:['Shroud or casing ID|Diámetro interior de camisa o revestimiento','in',5.5,.2,30],
      od:['Motor OD|Diámetro exterior del motor','in',4,.1,20],min:['Vendor minimum speed|Velocidad mínima del fabricante','ft/s',1,0,100]},
    ({q,dp,sg,eff,bore,od,min})=>{
      check(bore>od,'Motor must fit inside the flow conduit.|El motor debe caber en el conducto.');
      const h=2.309*dp/sg, gpm=42*q/1440, ph=gpm*h*sg/3960, v=q*ft3/86400/(area(bore)-area(od));
      return {rows:[[rate,'gpm',gpm],[head,'ft',h],[hp,'hp',ph],[power,'hp',ph*100/eff],
        ['Cooling velocity|Velocidad de enfriamiento','ft/s',v],['Velocity margin|Margen de velocidad','ft/s',v-min]]};
    });

  add('lift-duty','15','3–9, 16–17, 23–24','ESP pressure deficit and stages|Déficit de presión y etapas de la BEC',
    'Use a liquid-filled vertical column, linear inflow and the stage head and power at your target rate. Friction varies with the square of rate only in the sensitivity plot.|Use una columna vertical llena de líquido, afluencia lineal, carga y potencia por etapa al caudal objetivo. La fricción varía con el cuadrado del caudal solo en la gráfica de sensibilidad.',
    'Pwf = Pr − q/J  ·  Po = Pwh + G × TVD + ΔPf  ·  TDH = max(0, Po − Pwf)/G  ·  n = ceil(TDH/h)',
    {q:[rate,'STB/d',1800,.1,1e6],pr:['Reservoir pressure|Presión del yacimiento','psig',2200,1,50000],
      j:['Productivity index|Índice de productividad','STB/d/psi',1.5,.0001,10000],
      d:[depth,'ft',7500,1,60000],wh:wh(300),grad:['Liquid gradient|Gradiente de líquido','psi/ft',.35,.01,2],
      friction:['Friction at target|Fricción al caudal objetivo','psi',100,0,10000],h:[stage,'ft',18.63,.01,500],
      bhp:['Power per stage|Potencia por etapa','hp',.31,.001,500]},
    ({q,pr,j,d,wh,grad,friction,h,bhp})=>{
      const wf=pr-q/j, po=wh+grad*d+friction, req=Math.max(0,po-wf), tdh=req/grad, n=Math.ceil(tdh/h);
      check(wf>=0,'Target exceeds inflow at zero gauge pressure.|El objetivo supera la afluencia a presión manométrica cero.');
      return {rows:[['Flowing pressure at perforations|Presión fluyente en disparos','psig',wf],
        ['Required pressure at perforations|Presión requerida en disparos','psig',po],
        ['Pressure deficit|Déficit de presión','psi',req],['Total dynamic head|Carga dinámica total','ft',tdh],
        [stages,'',n],['Installed head|Carga instalada','ft',n*h],[power,'hp',n*bhp]],
        note:'The duty calculation assumes single-phase flow. Check fluid properties, intake gas, thrust and motor load independently.|El cálculo supone flujo monofásico. Verifique por separado propiedades, gas libre, empuje y carga del motor.',
        plot:[rate,'STB/d','Signed deficit|Déficit con signo','psi',sample(0,Math.min(q*1.25,pr*j),v=>wh+grad*d+friction*sq(v/q)-pr+v/j)]};
    });

  add('lift-curve','15','11–17','Read an ESP pump curve|Lectura de curva de una BEC',
    'Interpolate a single-stage catalog table at fixed speed. Include only the allowed rate interval. Replace the synthetic example with a qualified curve and check clearance separately.|Interpole una tabla de catálogo de una etapa a velocidad fija. Incluya solo el intervalo de caudal admisible. Sustituya el ejemplo sintético con una curva verificada y revise la holgura por separado.',
    'f = (Q − Qa)/(Qb − Qa)  ·  h = ha + f(hb − ha)  ·  η = Q(gpm) h SG / (3,960 BHP)',
    {q:q(1800),sg,bore:['Casing drift ID|Diámetro de paso del revestimiento','in',4.65,.1,30],
      od:['Maximum assembly OD|Diámetro exterior máximo del conjunto','in',4.25,.1,30],
      data:['Rows in bbl/d, ft/stage, hp/stage at fluid SG|Filas en bbl/d, ft/etapa, hp/etapa a la gravedad indicada','text','900,23,0.22\n1400,21,0.27\n1800,18.63,0.31\n2200,15,0.36']},
    ({q,sg,bore,od,data})=>{
      const rows=table(data,3);
      check(rows.every(r=>r[1]>0 && r[2]>0) && span(q,rows[0][0],rows.at(-1)[0]),
        'Enter positive heads and powers. The target must fall on the supplied curve.|Indique cargas y potencias positivas. El objetivo debe quedar dentro de la curva.');
      const i=Math.max(1,rows.findIndex(r=>r[0]>=q)), a=rows[i-1], b=rows[i];
      const lerp=j=>a[j]+(b[j]-a[j])*(q-a[0])/(b[0]-a[0]), h=lerp(1), p=lerp(2);
      const eff=100*q*42/1440*h*sg/(3960*p);
      check(eff<=100,'Efficiency exceeds 100%. Check units, density and power.|La eficiencia supera el 100 %. Revise unidades, densidad y potencia.');
      return {rows:[[stage,'ft',h],['Power per stage|Potencia por etapa','hp',p],['Hydraulic efficiency|Eficiencia hidráulica','%',eff],
        ['Diametral clearance|Holgura diametral','in',bore-od],['Positive clearance|Holgura positiva','',ok(bore>od)]],
        plot:[rate,'bbl/d',stage,'ft',rows.map(([x,y])=>[x,y])]};
    });

  // Z and free gas inventory held fixed to isolate the effect of compression.
  add('lift-gvf','16','1–5','Intake gas fraction and separation|Fracción de gas en succión y separación',
    'Enter the free gas remaining after solution at standard conditions and the liquid volume at intake. Compare two absolute pressures at constant temperature and Z.|Introduzca el gas libre después de disolución a condiciones estándar y el líquido en succión. Compare dos presiones absolutas a temperatura y Z constantes.',
    'Vg = 1,000 qg (1 − E) Z Tᴿ × 14.696 / (519.67 P)  ·  GVF = Vg / (Vg + 5.61458 QL)',
    {q:q(1800),gf:['Free gas|Gas libre','Mscf/d',350,0,1e6],p:['Intake pressure|Presión de succión','psia',800,5,50000],
      p2:['Comparison pressure|Presión de comparación','psia',1200,5,50000],temp,z,
      sep:['Free gas removal|Separación de gas libre','%',70,0,100],
      limit:['Equipment gas fraction screen|Límite de fracción de gas del equipo','%',15,.01,99.99]},
    ({q,gf,p,p2,temp,z,sep,limit})=>{
      const gasVolume=1000*gf*z*(temp+459.67)*atm/519.67, vl=q*ft3;
      const gvf=(pr,rem=sep)=>100*gasVolume*(1-rem/100)/(gasVolume*(1-rem/100)+vl*pr);
      const min=gasVolume?100*Math.max(0,1-vl*p*limit/((100-limit)*gasVolume)):0;
      return {rows:[['Raw gas fraction|Fracción de gas inicial','%',gvf(p,0)],
        ['Pump gas fraction|Fracción de gas en la bomba','%',gvf(p)],
        ['Comparison gas fraction|Fracción de gas de comparación','%',gvf(p2)],
        ['Separation at specified limit|Separación para el límite indicado','%',min]],
        note:'Changing pressure can also change solution gas, inflow and pump performance. This comparison isolates gas volume only.|La presión también puede cambiar el gas disuelto, la afluencia y el rendimiento. Aquí solo se compara el volumen de gas.',
        plot:[pressure,'psia','Intake gas fraction|Fracción de gas en succión','%',sample(.8*Math.min(p,p2),1.2*Math.max(p,p2),gvf)]};
    });

  add('lift-motor','16','6–11','Motor efficiency and cable losses|Eficiencia de motor y pérdidas en cable',
    'Compare two motor packages at equal shaft duty. Enter measured line currents and hot resistance per conductor. This annual comparison excludes drive and transformer losses.|Compare dos motores a igual potencia al eje. Introduzca las corrientes de línea y la resistencia en caliente de cada conductor. Se excluyen pérdidas del variador y transformador.',
    'P(kW) = 0.7457 hp/η + 3 I² R/1,000  ·  S = (P₁ − P₂) t C',
    {hp:[power,'hp',200,.1,5000],a:['Base efficiency|Eficiencia base','%',85,1,100],b:['Alternative efficiency|Eficiencia alternativa','%',93,1,100],
      i:['Base line current|Corriente base','A',70,0,5000],j:['Alternative current|Corriente alternativa','A',62,0,5000],
      r:['Resistance per conductor|Resistencia por conductor','Ω',1.5,0,100],
      h:['Run hours per year|Horas de operación al año','h',8000,0,8760],cost:['Energy price|Precio de energía','USD/kWh',.09,0,10],
      cap:['Incremental investment|Inversión incremental',usd,20000,0,1e9]},
    ({hp,a,b,i,j,r,h,cost,cap})=>{
      const p=(eta,current)=>hp*.745699872*100/eta+3*sq(current)*r/1000, base=p(a,i), alt=p(b,j), save=(base-alt)*h;
      return {rows:[['Base power|Potencia base','kW',base],['Alternative power|Potencia alternativa','kW',alt],
        ['Annual energy saved|Ahorro anual de energía','kWh',save],['Annual savings|Ahorro anual',usd,save*cost],
        ['Simple payout|Recuperación simple','mo',save*cost>0?12*cap/(save*cost):null]]};
    });

  add('lift-injection','17','4–6','Gas lift response and net value|Respuesta y valor neto del bombeo neumático',
    'Enter steady tests from one well in increasing injection order. Compare observed choices within the available gas budget. Produced gas excludes recycled gas.|Ingrese pruebas estabilizadas de un pozo en orden creciente de inyección. Compare los casos medidos dentro del presupuesto de gas. El gas producido excluye el reciclado.',
    'GLR = 1,000 (Qg + Qinj)/(Qo + Qw)  ·  M = Co Qo − Cw Qw − Cg Qinj',
    {max:['Available gas|Gas disponible','Mscf/d',1200,0,2e6],co:['Oil netback|Valor neto del aceite','USD/STB',58,0,1000],
      cw:['Water cost|Costo de agua','USD/bbl',1.5,0,500],cg:['Gas cost|Costo de gas','USD/Mscf',2,0,500],
      data:['Rows of injection Mscf/d, oil STB/d, water bbl/d, produced gas Mscf/d|Filas de inyección Mscf/d, aceite STB/d, agua bbl/d, gas producido Mscf/d','text',
        '0,130,180,80\n300,200,245,120\n600,240,310,144\n900,248,360,149\n1200,250,390,150\n1500,245,400,147']},
    ({max,co,cw,cg,data})=>{
      const tests=table(data,4), valid=tests.filter(r=>r[0]<=max);
      check(valid.length && tests.every(r=>r[1]+r[2]>0),'Use at least one affordable test and positive liquid totals.|Se requiere una prueba dentro del presupuesto y totales positivos de líquido.');
      const net=([i,o,w])=>co*o-cw*w-cg*i;
      const best=fn=>valid.reduce((a,b)=>fn(b)>fn(a)?b:a);
      const top=best(net), [i,o,w,g]=top;
      return {rows:[['Gas at peak tested oil|Gas al máximo aceite probado','Mscf/d',best(r=>r[1])[0]],
        ['Gas at best tested margin|Gas al mejor margen probado','Mscf/d',i],[oil,'STB/d',o],
        ['Effective GLR|RGL efectiva','scf/bbl',1000*(g+i)/(o+w)],['Net margin|Margen neto','USD/d',net(top)],
        ['Change vs first test|Cambio respecto a la primera prueba','USD/d',net(top)-net(tests[0])]],
        plot:[injection,'Mscf/d','Test margin|Margen de prueba','USD/d',tests.map(r=>[r[0],net(r)])]};
    });

  // Hydrostatic gas law integrated at a constant T and Z. Solve the first
  // crossing of the gas and liquid pressure lines on each unloading step.
  add('lift-unloading','17','7–10','Gas lift pressure traverse and unloading|Perfil de presión y descarga por gas',
    'Compare a static gas annulus against a liquid column. At each ideal crossing replace the overlying liquid gradient with a supplied unloaded gradient. This illustration omits valve dynamics and friction.|Compare un anular de gas estático con una columna de líquido. En cada cruce ideal sustituya el gradiente superior por el gradiente descargado. Se omiten la dinámica de válvulas y la fricción.',
    'Pc = (Pcs+14.696) exp[28.97 γg D/(144 × 10.7316 Z Tᴿ)] − 14.696  ·  Pt = Pwh + Gu Du + 0.052 ρ (D−Du)',
    {d,wh:wh(100),pc:['Surface casing pressure|Presión superficial del anular','psig',1000,0,30000],
      rho:['Initial fluid weight|Peso inicial del fluido','lb/gal',9,1,25],temp,z,gg,
      unload:['Unloaded gradient|Gradiente descargado','psi/ft',.19,0,1.3],
      dp:['Assumed differential|Diferencial supuesto','psi',50,0,5000]},
    ({d,wh,pc,rho,temp,z,gg,unload,dp})=>{
      const grad=.052*rho, k=28.97*gg/(144*10.7316*z*(temp+459.67));
      check(unload<grad && k*d<2,'Check the unloaded gradient and gas column assumptions.|Revise el gradiente descargado y la columna de gas.');
      const casing=x=>(pc+atm)*Math.exp(k*x)-atm;
      const margin=(x,u=0)=>casing(x)-wh-unload*u-grad*(x-u)-dp;
      const rows=[['Liquid pressure at target|Presión del líquido al objetivo','psig',wh+grad*d],
        ['Casing pressure at target|Presión anular al objetivo','psig',casing(d)],
        ['Initial margin at target|Margen inicial al objetivo','psi',margin(d)]];
      // Minimum margin lies at an endpoint or where the gradients agree.
      const bottom=Math.min(d,Math.log(grad/((pc+atm)*k))/k);
      let previous=0;
      for(let i=1;i<=10 && previous<d;i++){
        if(margin(previous,previous)<=0)break;
        let lo=previous, hi=bottom;
        if(hi<=lo || margin(hi,previous)>=0)lo=d;
        else for(let j=0;j<54;j++){
          const mid=(lo+hi)/2;
          if(margin(mid,previous)>0)lo=mid;else hi=mid;
        }
        if(lo-previous<0.01)break;
        rows.push([`Reach after step ${i}|Alcance tras paso ${i}`,'ft',lo]);
        previous=lo;
      }
      return {rows,note:'Ideal pressure intersections only, limited to ten steps. Actual valve spacing requires measured gradients and equipment data.|Cruces ideales de presión hasta diez pasos. El espaciamiento real requiere gradientes medidos y datos del equipo.',
        plot:[depth,'ft','Initial differential margin|Margen diferencial inicial','psi',sample(0,d,x=>margin(x))]};
    });

  add('lift-ipo','17','11–12','Injection pressure operated valve|Válvula operada por presión de inyección',
    'Use local pressures on one consistent basis. The dome pressure must already account for temperature at depth. Static balance excludes spring, hysteresis and flowing forces.|Use presiones locales con la misma referencia. La presión del domo ya debe incluir la temperatura a profundidad. El equilibrio estático excluye resorte, histéresis y fuerzas de flujo.',
    'R = Ap/Ab  ·  Pc* = (Pd − R Pt)/(1−R)  ·  Fnet = Pc(Ab − Ap) + Pt Ap − Pd Ab',
    {ab:['Bellows area|Área de fuelle','in²',.77,.001,100],port:['Port diameter|Diámetro de puerto','in',.25,.001,10],
      pd:['Dome pressure|Presión de domo','psig',1100,0,40000],pt:['Tubing pressure|Presión de tubería','psig',800,0,40000],
      pc:['Casing pressure|Presión anular','psig',1150,0,40000]},
    ({ab,port,pd,pt,pc})=>{
      const ap=Math.PI*sq(port)/4,r=ap/ab;
      check(r<1,'Port area must be smaller than bellows area.|El puerto debe tener menor área que el fuelle.');
      const force=pc*(ab-ap)+pt*ap;
      return {rows:[['Port area|Área de puerto','in²',ap],['Area ratio|Relación de áreas','',r],
        ['Opening pressure balance|Presión de equilibrio de apertura','psig',(pd-r*pt)/(1-r)],
        ['Opening force|Fuerza de apertura','lbf',force],['Closing force|Fuerza de cierre','lbf',pd*ab],
        ['Net force|Fuerza neta','lbf',force-pd*ab]]};
    });

  add('lift-tracer','17','13','Multiple injection points|Inyección multipunto',
    'Allocate the measured total injection using a tracer survey. Use corrected fractions from the survey, in increasing depth order.|Distribuya la inyección total medida con un estudio de trazadores. Use fracciones corregidas por el estudio en orden de profundidad.',
    'Qi = Qtotal fi  ·  D̄ = Σ fi Di',
    {g:[injection,'Mscf/d',600,.1,2e6],data:['Rows of valve TVD (ft), tracer share (%)|Filas de profundidad vertical de válvula (ft), fracción de trazador (%)','text','5600,70\n6800,30']},
    ({g,data})=>{
      const a=table(data,2,true,1);
      check(a.length<=30 && Math.abs(a.reduce((s,r)=>s+r[1],0)-100)<1e-6,
        'Use up to 30 points totaling 100%.|Use hasta 30 puntos que sumen 100 %.');
      const rows=a.map((r,i)=>[`Valve ${i+1}|Válvula ${i+1}`,'Mscf/d',r[1]*g/100]);
      rows.unshift(['Effective depth|Profundidad efectiva','ft',a.reduce((s,r)=>s+r[0]*r[1]/100,0)],
        ['Active points|Puntos activos','',a.filter(r=>r[1]>0).length]);
      return {rows};
    });

  add('lift-lagl','19','2–5','Liquid-assisted gas lift balance|Balance de bombeo neumático asistido con líquido',
    'Use average in-situ densities and a measured minimum downward superficial liquid velocity. Compare the required static density with the available liquid. Slip and friction must be supplied independently.|Use densidades medias en sitio y una velocidad superficial descendente mínima de líquido medida. Compare la densidad estática requerida con la disponible. El deslizamiento y la fricción se determinan por separado.',
    'ρreq = 144 (Pt + ΔPloss − Pinj)/D  ·  HL = (ρreq − ρg)/(ρL − ρg)  ·  QL,min = A vmin',
    {d,pt:['Receiving pressure at depth|Presión receptora a profundidad','psig',2350,0,50000],
      pin:['Surface injection pressure|Presión superficial de inyección','psig',1000,0,50000],
      loss:['Valve and friction allowance|Margen de válvula y fricción','psi',150,0,20000],
      rg:[gasDensity,'lb/ft³',4,.001,100],rl:['Liquid density|Densidad del líquido','lb/ft³',63,1,200],
      id:['Outer conduit ID|Diámetro interior del conducto exterior','in',5.5,.1,30],
      od:['Inner string OD or zero|Diámetro exterior de sarta interna o cero','in',2.875,0,30],
      v:['Measured transport threshold|Umbral medido de transporte','ft/s',1.5,.01,100]},
    ({d,pt,pin,loss,rg,rl,id,od,v})=>{
      check(rl>rg && id>od,'Check gas and liquid densities and diameters.|Revise densidades y diámetros.');
      const req=Math.max(0,144*(pt+loss-pin)/d), h=Math.max(0,(req-rg)/(rl-rg));
      return {rows:[['Required bulk density|Densidad global requerida','lb/ft³',req],
        ['Minimum static liquid fraction|Fracción líquida estática mínima','%',h<=1?h*100:null],
        ['Liquid-only pressure margin|Margen de presión con líquido solo','psi',pin+rl*d/144-loss-pt],
        ['Liquid flow at transport threshold|Caudal de líquido al umbral de transporte','bbl/d',(area(id)-area(od))*v*86400/ft3]],
        note:h>1?'The required density exceeds the liquid density.|La densidad requerida supera la del líquido.':
          'Holdup is a volume fraction at depth. It does not specify the surface injection split.|La retención es una fracción volumétrica a profundidad. No determina la proporción de inyección en superficie.'};
    });

  add('lift-sagl','19','6–15','Surfactant pilot comparison|Evaluación de prueba de surfactante',
    'Compare matched operating periods against a decline-adjusted baseline. Enter averages for each interval. Keep gas recycle out of oil revenue.|Compare periodos equivalentes con una referencia ajustada por declinación. Ingrese promedios de cada intervalo. Excluya el gas reciclado del ingreso por aceite.',
    'ΔQo = Qo,test − Qo,base × (1 − d)  ·  ΔM = ΔQo Co − ΔQw Cw − ΔQg Cg − Ctreat',
    {base:['Reference oil|Aceite base','STB/d',240,.1,1e6],test:['Pilot oil|Aceite en prueba','STB/d',270,0,1e6],
      decline:['Oil decline to pilot midpoint|Declinación de aceite hasta mitad de prueba','%',3,0,99.99],
      w0:['Reference water|Agua base','bbl/d',900,0,1e6],w1:['Pilot water|Agua en prueba','bbl/d',995,0,1e6],
      g0:['Reference injection|Inyección base','Mscf/d',900,0,1e6],g1:['Pilot injection|Inyección en prueba','Mscf/d',800,0,1e6],
      co:['Oil netback|Valor neto del aceite','USD/STB',55,0,1000],cw:['Water cost|Costo de agua','USD/bbl',1.5,0,1000],
      cg:['Lift gas cost|Costo de gas de inyección','USD/Mscf',2,0,500],treat:['Treatment cost|Costo del tratamiento','USD/d',300,0,1e7],
      days:['Test duration|Duración de la prueba','d',30,.01,20000]},
    ({base,test,decline,w0,w1,g0,g1,co,cw,cg,treat,days})=>{
      const ref=base*(1-decline/100), delta=test-ref, net=delta*co-(w1-w0)*cw-(g1-g0)*cg-treat;
      return {rows:[['Adjusted reference oil|Aceite base ajustado','STB/d',ref],
        ['Oil uplift|Incremento de aceite','%',100*delta/ref],['Incremental oil|Aceite incremental','STB',days*delta],
        ['Incremental water|Agua incremental','bbl',days*(w1-w0)],['Incremental margin|Margen incremental','USD/d',net],
        ['Test net value|Valor neto de la prueba',usd,days*net]],
        note:'Check uptime, drawdown, injection depth and offset activity before attributing a change to treatment.|Revise disponibilidad, abatimiento, profundidad de inyección y actividad vecina antes de atribuir cambios al tratamiento.'};
    });

  add('lift-dosing','19','16–25','Chemical metering and inventory|Dosificación e inventario de químicos',
    'Reconcile a timed pump against target product ppm by volume on produced water. Compare two calibration periods. Pump rates are continuous equivalents while energized.|Compare una bomba temporizada con las ppm volumétricas objetivo de producto en agua producida. Use dos periodos de calibración y caudales continuos equivalentes durante el encendido.',
    'Vtarget = 42 Qw ppm/10⁶  ·  Vactual = (ton/tcycle)[Q₁ f + Q₂ (1 − f)]  ·  days = Vtank/Vactual',
    {q:['Produced water|Agua producida','bbl/d',1550,0,1e6],ppm:['Product concentration|Concentración de producto','ppmv',100,0,1e5],
      day:['Day calibration|Calibración diurna','gal/d',32.5,0,1e5],night:['Night calibration|Calibración nocturna','gal/d',27.625,0,1e5],
      hours:['Day period|Periodo diurno','h',12,0,24],on:['Pump on per cycle|Encendido por ciclo','s',3,0,86400],
      period:['Cycle length|Duración del ciclo','s',15,.01,86400],tank:['Usable inventory|Inventario utilizable','gal',110,0,1e6]},
    ({q,ppm,day,night,hours,on,period,tank})=>{
      check(on<=period,'On time exceeds cycle duration.|El tiempo de encendido supera la duración del ciclo.');
      const req=42*q*ppm/1e6, avg=(day*hours+night*(24-hours))/24, actual=avg*on/period;
      return {rows:[['Target volume|Volumen objetivo','gal/d',req],['Estimated timed volume|Volumen temporizado estimado','gal/d',actual],
        ['Achieved concentration|Concentración alcanzada','ppmv',q?1e6*actual/(42*q):null],
        ['Delivery deviation|Desviación de entrega','%',req?100*(actual/req-1):null],
        ['Equivalent duty|Fracción equivalente de encendido','%',avg?100*req/avg:null],
        ['Inventory coverage|Autonomía del inventario','d',actual?tank/actual:null]],
        note:!q?'No water flow. A timed pump may still consume stock.|Sin flujo de agua. Una bomba temporizada aún puede consumir inventario.':
          req>avg?'Target exceeds calibrated capacity.|El objetivo supera la capacidad calibrada.':
          'Volume basis only. Verify concentration basis and chemical compatibility independently.|Solo base volumétrica. Verifique la base de concentración y la compatibilidad química por separado.'};
    });

  add('lift-meter-economics','19','24–25','Chemical meter payout|Recuperación de inversión en medición química',
    'Compare annual spend with and without metering. Apply rate savings only to the spend left after eliminating shut-in losses. No avoided workover costs are assumed.|Compare el gasto anual con y sin medición. Aplique el ahorro de dosificación solo al gasto restante tras eliminar pérdidas por cierre. No se suponen reparaciones evitadas.',
    'S = B [f + (1−f) s] − O  ·  payout = 12 I/S',
    {annual:['Annual cost|Costo anual',usd,15000,0,1e9],off:['Avoidable shut-in share|Fracción evitable durante cierres','%',10,0,100],
      save:['Other volume saving|Otro ahorro de volumen','%',5,0,100],opex:['Annual meter upkeep|Mantenimiento anual del medidor',usd,200,0,1e9],
      cap:['Installed cost|Costo instalado',usd,1100,0,1e9]},
    ({annual,off,save,opex,cap})=>{
      const s=annual*(off/100+(1-off/100)*save/100)-opex;
      return {rows:[['Annual net savings|Ahorro anual neto',usd,s],['Simple payout|Recuperación simple','mo',s>0?12*cap/s:null]],
        plot:[time,'mo','Net cash|Flujo neto',usd,sample(0,36,t=>s*t/12-cap)]};
    });

  add('lift-srp','20','5–9, 16–17','Rod pump displacement and power|Desplazamiento y potencia del bombeo mecánico',
    'Enter effective downhole stroke, volumetric efficiency and sheave pitch diameters. Assume no belt slip, a vented annulus and constant liquid density.|Introduzca la carrera efectiva de fondo, eficiencia volumétrica y diámetros primitivos de poleas. Suponga transmisión sin deslizamiento, anular venteado y densidad constante.',
    'N = RPM d/(Z D)  ·  Q = 0.1484 π Dp² N S ηv/4  ·  NL = H + Pwh/(0.433 SG)  ·  HP = 7.36×10⁻⁶ Q SG NL',
    {rpm:['Motor speed|Velocidad del motor','rpm',1200,1,6000],small:['Motor sheave|Polea de motor','in',4,.1,100],
      large:['Gearbox sheave|Polea de caja reductora','in',32,.1,200],z:['Gear reduction|Reducción de engranes','',30,1,500],
      diam:['Plunger diameter|Diámetro de émbolo','in',1.75,.1,10],s:['Effective stroke|Carrera efectiva','in',110,1,600],
      eff:['Volumetric efficiency|Eficiencia volumétrica','%',78,0,100],sg,h:['Fluid level TVD|Profundidad vertical del nivel de fluido','ft',4500,0,60000],wh:wh(150)},
    ({rpm,small,large,z,diam,s,eff,sg,h,wh})=>{
      const n=rpm*small/(z*large), ap=Math.PI*sq(diam)/4, gross=.1484*ap*n*s, liquid=gross*eff/100, lift=h+wh/(.433*sg);
      return {rows:[['Pump speed|Velocidad de bombeo','spm',n],['Plunger area|Área del émbolo','in²',ap],
        ['Theoretical displacement|Desplazamiento teórico','bbl/d',gross],[rate,'bbl/d',liquid],
        ['Net lift|Elevación neta','ft',lift],[hp,'hp',7.36e-6*liquid*sg*lift]],
        note:'Hydraulic power excludes rod dynamics, friction and drivetrain losses. Check equipment limits separately.|La potencia hidráulica excluye dinámica de varillas, fricción y pérdidas de transmisión. Verifique límites del equipo por separado.',
        plot:['Volumetric efficiency|Eficiencia volumétrica','%',rate,'bbl/d',sample(0,100,x=>gross*x/100)]};
    });

  add('lift-card','20','7–12','Dynamometer card work and load range|Trabajo y rango de carga de carta dinamométrica',
    'Paste time-ordered surface position and tensile load for one complete stroke cycle. A closing segment is added. Compare load spread with a reference card.|Pegue posición y carga de tensión superficiales ordenadas en el tiempo para un ciclo completo. Se añade un segmento de cierre. Compare el intervalo de carga con una carta base.',
    'W = abs(Σ ½(Fi + Fi+1)(xi+1 − xi))/12  ·  P = W × SPM/33,000  ·  ΔF = Fmax − Fmin',
    {spm:['Stroke frequency|Frecuencia de carrera','spm',8,.1,60],
      ref:['Reference load spread|Rango de carga base','lbf',5898,0,1e6],
      data:['Cycle rows of position (in), load (lbf)|Filas del ciclo con posición (in), carga (lbf)','text',
        '0,5550\n5,11790\n95,11790\n100,5550\n0,5550']},
    ({spm,ref,data})=>{
      const pts=table(data,2,false,3), load=pts.map(r=>r[1]), x=pts.map(r=>r[0]);
      const high=Math.max(...load),low=Math.min(...load);
      const work=Math.abs(pts.reduce((s,[x,f],i)=>{
        const [next,g]=pts[(i+1)%pts.length];return s+(f+g)*(next-x)/24;
      },0));
      check(Math.max(...x)>Math.min(...x),'Stroke has zero travel.|La carrera no tiene desplazamiento.');
      return {rows:[['Peak load|Carga máxima','lbf',high],['Minimum load|Carga mínima','lbf',low],
        ['Change in spread|Cambio en rango','lbf',high-low-ref],['Work per cycle|Trabajo por ciclo','ft·lbf',work],
        ['Polished rod power|Potencia en varilla pulida','hp',work*spm/33000]],
        note:'Surface card only. A change in spread alone cannot identify downhole friction or gas interference.|Solo carta de superficie. El cambio de rango por sí solo no identifica fricción de fondo ni interferencia de gas.'};
    });

  add('lift-fluid-level','20','18–19','Fluid level to bottomhole pressure|Del nivel de fluido a la presión de fondo',
    'Use vertical depths, a calibrated gas-cut density factor for the zero-net-liquid-flow interval and a separate gradient below the intake. The gas column is static.|Use profundidades verticales, un factor de densidad calibrado para el intervalo de flujo neto de líquido cero y un gradiente distinto debajo de la succión. La columna de gas es estática.',
    'Plevel,a = Pcs,a exp[28.97 γg H/(144 × 10.7316 Z Tᴿ)]  ·  Pbh = Plevel + 0.433 SG Fy (Dp−H) + Gf (D−Dp)',
    {d,level:['Fluid level TVD|Nivel de fluido vertical','ft',4000,0,60000],
      intake:['Intake TVD|Profundidad vertical de succión','ft',7100,0,60000],pc:['Surface casing pressure|Presión superficial del anular','psig',150,0,30000],
      temp,z,gg,sg,fy:['Density correction factor|Factor de corrección de densidad','',.7,0,1],
      grad:['Gradient below pump|Gradiente debajo de bomba','psi/ft',.32,0,2]},
    ({d,level,intake,pc,temp,z,gg,sg,fy,grad})=>{
      check(level<=intake && intake<=d,'Depths must follow fluid level, intake and perforations.|En orden de profundidad deben aparecer nivel, succión y disparos.');
      const gas=(pc+atm)*Math.expm1(28.97*gg*level/(144*10.7316*z*(temp+459.67)));
      const two=.433*sg*fy*(intake-level), below=grad*(d-intake);
      return {rows:[['Gas contribution|Aporte del gas','psi',gas],['Gas-cut column|Columna con gas','psi',two],
        ['Intake pressure|Presión de succión','psig',pc+gas+two],['Bottomhole pressure|Presión de fondo','psig',pc+gas+two+below]],
        plot:['Density factor|Factor de densidad','','Bottomhole pressure|Presión de fondo','psig',
          sample(0,1,f=>pc+gas+.433*sg*f*(intake-level)+below)]};
    });

  add('plunger-range','p','3–14, 20','Plunger production ranges|Intervalos de producción con émbolo',
    'Look up overlapping classroom ranges at a reported gas and liquid rate. Nominal tubing sizes and flow ranges are illustrative. Check actual restrictions, liquid buildup and well deviation independently.|Consulte intervalos de clase superpuestos a los caudales reportados. Los tamaños nominales e intervalos son ilustrativos. Verifique restricciones, acumulación de líquido y desviación por separado.',
    'GLR = 1,000 Qg / QL  ·  Qmin ≤ Q ≤ Qmax',
    {q:q(45),g:g(375)},
    ({q,g})=>{
      const bands=[
        ['Conventional|Convencional',10,300,1,50],['Fast fall|Caída rápida',150,400,10,50],
        ['Bypass 2⅜ in',250,1200,1,350],['Bypass 2⅞ in',250,1800,1,700],
        ['2⅞ in · 2 slots|2⅞ in · 2 ranuras',250,400,1,50],['2⅞ in · 3 slots|2⅞ in · 3 ranuras',350,600,5,75],
        ['2⅞ in · 4 slots|2⅞ in · 4 ranuras',500,900,20,100],['2⅞ in · 5 slots|2⅞ in · 5 ranuras',600,1800,75,500],
        ['2⅞ in · high flow|2⅞ in · alto caudal',700,2000,75,700]];
      return {rows:[[glr,'scf/bbl',1000*g/q],...bands.map(([label,a,b,c,d])=>[label,'',ok(span(g,a,b)&&span(q,c,d))])],
        note:'The high-flow row and general bypass envelope have different upper bounds. A match is only a reason for further review.|La fila de alto caudal y el intervalo general de derivación tienen límites superiores distintos. Una coincidencia solo justifica una revisión adicional.'};
    });

  add('plunger-cycle','p','15, 21–25, 29','Plunger cycle and failed arrivals|Ciclo del émbolo y llegadas fallidas',
    'Compare a conventional cycle with a bypass cycle where descent can continue after reopening. Use measured mean speeds and an observed failure fraction. Recovery time follows each failed attempt.|Compare un ciclo convencional con uno de derivación que permite seguir descendiendo al reabrir. Use velocidades medias medidas y la fracción observada de fallos. Cada intento fallido incluye recuperación.',
    'td = MD/vd  ·  tu = MD/vu  ·  tok = max(tc,td) + tu + ta  ·  E[t] = (1−f) tok + f (tc + timeout + tr)',
    {md:['Travel length along tubing|Recorrido en tubería','ft',8000,1,60000],
      fall:['Fall speed|Velocidad de caída','ft/min',700,1,10000],rise:['Rise speed|Velocidad de ascenso','ft/min',700,1,10000],
      close:['Closed period|Periodo de cierre','min',1,0,1440],after:['Afterflow|Flujo posterior','min',12,0,1440],
      timeout:['Open window|Ventana abierta','min',30,.1,1440],recover:['Extra recovery|Recuperación adicional','min',20,0,1440],
      miss:['Missed arrivals|Llegadas fallidas','%',5,0,100],slug:['Net liquid per arrival|Líquido neto por llegada','bbl',1.25,0,1000]},
    ({md,fall,rise,close,after,timeout,recover,miss,slug})=>{
      const down=md/fall,up=md/rise,open=Math.max(0,down-close)+up,good=close+open+after;
      const f=miss/100, avg=(1-f)*good+f*(close+timeout+recover), arrivals=1440*(1-f)/avg;
      const feasible=open<=timeout;
      return {rows:[['Descent time|Tiempo de descenso','min',down],['Ascent time|Tiempo de ascenso','min',up],
        ['Conventional closed margin|Margen de cierre convencional','min',close-down],
        ['Bypass open to arrival|De apertura a llegada con derivación','min',open],
        ['Open window margin|Margen de ventana abierta','min',timeout-open],
        ['Mean bypass cycle|Ciclo medio con derivación','min',feasible?avg:null],
        ['Expected arrivals|Llegadas esperadas','1/d',feasible?arrivals:null],
        ['Recovered liquid|Líquido recuperado','bbl/d',feasible?slug*arrivals:null]],
        note:feasible?'Constant average travel speeds neglect pressure buildup and impact energy. Verify against measured cycles.|Las velocidades medias constantes omiten acumulación de presión y energía de impacto. Compare con ciclos medidos.':
          'The modeled arrival falls outside the open window. No production estimate is shown.|La llegada calculada queda fuera de la ventana abierta. Se omite la estimación de producción.'};
    });

  add('plunger-history','p','10, 22–29','Arrival history and consistency|Historial y consistencia de llegadas',
    'Enter one measured open-to-arrival time per line in minutes. Use zero for a missed trip. Subtract known residual descent time before estimating average ascent speed.|Indique el tiempo medido de apertura a llegada en minutos, uno por línea. Use cero para un viaje fallido. Reste el descenso residual conocido antes de estimar la velocidad media de ascenso.',
    'vi = MD/(ti − tres)  ·  CV = 100 σ(v)/mean(v)',
    {md:['Travel length along tubing|Recorrido en tubería','ft',8000,1,60000],
      rem:['Descent after opening|Descenso tras apertura','min',0,0,1440],
      lo:['Lower reference|Referencia inferior','ft/min',500,1,20000],
      hi:['Upper reference|Referencia superior','ft/min',900,1,20000],
      data:['Arrival times in min, one per line|Tiempos de llegada en min, uno por línea','text','12\n11.8\n0\n12.4\n14\n9\n8\n18']},
    ({md,rem,lo,hi,data})=>{
      const trips=table(data,1,false).flat(), arrived=trips.filter(v=>v>0);
      check(lo<hi && arrived.every(v=>v>rem),'Check speed limits and descent correction.|Revise límites de velocidad y corrección por descenso.');
      const speeds=arrived.map(v=>md/(v-rem)), n=speeds.length;
      const mean=n?speeds.reduce((s,v)=>s+v,0)/n:null;
      const cv=n>1?100*Math.sqrt(speeds.reduce((s,v)=>s+sq(v-mean),0)/n)/mean:null;
      return {rows:[['Missed trips|Viajes fallidos','',trips.length-n],
        ['Arrivals|Llegadas','%',100*n/trips.length],['Mean ascent speed|Velocidad media de ascenso','ft/min',mean],
        ['Speed variation coefficient|Coeficiente de variación de velocidad','%',cv],
        ['Slow arrivals|Llegadas lentas','',speeds.filter(v=>v<lo).length],
        ['Fast arrivals|Llegadas rápidas','',speeds.filter(v=>v>hi).length]],
        note:'These are travel averages, not measured impact speeds. Check missed detections and sensor timing before interpreting outliers.|Son promedios de recorrido. Verifique detecciones perdidas y tiempos del sensor antes de interpretar valores atípicos.'};
    });

  if(typeof module!=='undefined')module.exports=items;
  else (window.OilCourse ||= []).push(...items);
})();
