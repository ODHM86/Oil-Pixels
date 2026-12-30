'use strict';
// PETR 5316, days 1–7. Each model accepts the base units indicated here.
// Never apply demonstration correlations as pressure, integrity or safety limits.
(() => {
  const items=[], {PI,log,sqrt,exp,abs}=Math, bbl=5.614583333333333, gc=32.174;
  const add=(day,pages,id,title,help,equation,inputs,run)=>items.push({day:String(day),pages,id,title,help,equation,inputs,run});
  const field=(label,unit,x,min=0,max=1e10)=>[label,unit,x,min,max];
  const positive=(label,u,x)=>field(label,u,x,1e-10);
  const fraction=(label,x)=>field(label,'',x,0,1);
  const P=(s,x)=>positive(s,'psia',x), T=field('Temperature|Temperatura','°F',160,-450,650),
    Z=positive('Gas factor Z|Factor Z del gas','',.91), sg=positive('Gas gravity|Densidad relativa del gas','',.7),
    D=positive('Inside diameter|Diámetro interior','in',4), length=positive('Length|Longitud','ft',5000),
    rho=positive('Liquid density|Densidad del líquido','lb/ft³',52), mu=positive('Viscosity|Viscosidad','cP',1.2),
    rate=positive('Liquid rate|Caudal de líquido','bbl/d',2000), k=positive('Permeability|Permeabilidad','md',12),
    h=positive('Net thickness|Espesor neto','ft',40), re=positive('Drainage radius|Radio de drenaje','ft',1000),
    rw=positive('Well radius|Radio del pozo','ft',.33), B=positive('Oil FVF|Factor volumétrico','RB/STB',1.2),
    pr=P('Reservoir pressure|Presión de yacimiento',3200), pw=P('Bottomhole pressure|Presión de fondo',1800),
    S=field('Skin|Daño','',2,-10,500), qg=positive('Gas rate|Caudal de gas','Mscf/d',1900);
  function check(ok,msg='Review the physical range of inputs.|Revise el intervalo físico de los datos.'){if(!ok)throw Error(msg);}
  const sweep=(a,b,fn)=>Array.from({length:51},(_,i)=>{const x=a+(b-a)*i/50;return [x,fn(x)];});
  const area=d=>PI*(d/12)**2/4;
  const rhoG=(p,t,z,g)=>2.699*g*p/(z*(t+459.67));
  function pairs(text){
    const a=text.trim().split(/\r?\n/).map(s=>s.trim().split(/[\s,;]+/).map(Number));
    check(a.length>=2&&a.length<=5000&&a.every(r=>r.length===2&&r.every(Number.isFinite)),'Enter two numeric columns on at least two lines.|Introduzca dos columnas numéricas en dos filas como mínimo.');
    return a;
  }
  function lin(a){
    const mean=i=>a.reduce((s,r)=>s+r[i],0)/a.length,x=mean(0),y=mean(1);
    const ss=a.reduce((s,r)=>s+(r[0]-x)**2,0);check(ss>0);
    const m=a.reduce((s,r)=>s+(r[0]-x)*(r[1]-y),0)/ss;
    return [m,y-m*x];
  }
  add(1,'9–13','phase-volume','Gas expansion and phase split|Expansión de gas y reparto de fases',
    'Use one pressure and temperature. GOR includes gas in solution. Input volumes use the same standard conditions.|Use una presión y temperatura. La RGA incluye gas disuelto. Use la misma referencia estándar.',
    'Bg = 0.02827 Z T(R)/p, qgf = qo max(GOR − Rs, 0), GVF = Vg/(Vg + VL)',
    {p:P('Line pressure|Presión de línea',500),T,Z,qo:positive('Oil rate|Caudal de aceite','STB/d',500),qw:field('Water rate|Caudal de agua','bbl/d',120),B,
     gor:field('Producing GOR|RGA de producción','scf/STB',700),rs:field('Solution GOR|RGA en solución','scf/STB',200)},
    ({p,T,Z,qo,qw,B,gor,rs})=>{
      const bg=.02827*Z*(T+459.67)/p,g=qo*Math.max(0,gor-rs),v=g*bg/bbl,l=qo*B+qw;
      return {rows:[['Bg','ft³/scf',bg],['Free gas|Gas libre','Mscf/d',g/1000],['Line gas|Gas en línea','bbl/d',v],['Line liquid|Líquido en línea','bbl/d',l],['GVF','%',100*v/(v+l)]]};
    });
  add(1,'14–18, 25–31','radial-skin','Radial oil inflow and damage|Afluencia radial y daño',
    'Circular drainage, pseudo-steady flow above bubble point. Additional skin is additive.|Drenaje circular en flujo seudoestacionario por encima de la presión de burbuja. El daño adicional es aditivo.',
    'Sd = (k/kd − 1) ln(rd/rw), J = 0.00708 kh/[μ B (ln(re/rw) − 0.75 + S + Sd)]',
    {pr,pw,k,h,mu,B,re,rw,S,rd:positive('Altered radius|Radio alterado','ft',1),kd:positive('Altered permeability|Permeabilidad alterada','md',6)},
    ({pr,pw,k,h,mu,B,re,rw,S,rd,kd})=>{
      const sd=(k/kd-1)*log(rd/rw),r=log(re/rw)-.75,J=.00708*k*h/(mu*B*(r+S+sd));
      check(pr>pw&&re>rd&&rd>=rw&&J>0&&r>0);
      return {rows:[['Sd','',sd],['Total skin|Daño total','',sd+S],['PI','STB/d/psi',J],['Oil rate|Caudal de aceite','STB/d',J*(pr-pw)],['Flow efficiency|Eficiencia de flujo','%',100*r/(r+sd+S)]],
        plot:['Pwf','psia','Oil rate|Caudal de aceite','STB/d',sweep(pw,pr,x=>J*(pr-x))]};
    });
  add(1,'19–21, 31–35','gas-multi','Gas deliverability from a multi-rate test|Potencial de gas por prueba multicaudal',
    'Use stabilized or equal-duration isochronal readings. Enter a stabilized point separately to anchor the fitted exponent.|Use lecturas estabilizadas o isocronales de igual duración. Indique un punto estabilizado para ajustar el coeficiente.',
    'log q = log C + n log(pr² − pw²), Δp²/q = A + Dq',
    {pr,raw:['q (Mscf/d), pw (psia)','text','1100,3000\n2700,2500\n3600,2000\n4300,1400'],qa:positive('Stabilized rate|Caudal estabilizado','Mscf/d',3600),pa:P('Stabilized Pwf|Pwf estabilizada',2000),pw},
    ({pr,raw,qa,pa,pw})=>{
      const a=pairs(raw);check(pr>Math.max(pa,pw)&&a.every(([q,p])=>q>0&&p>0&&p<pr));
      const [n,c]=lin(a.map(([q,p])=>[log(pr**2-p**2),log(q)])),[d,r]=lin(a.map(([q,p])=>[q,(pr**2-p**2)/q]));
      check(n>0);const C=qa/(pr**2-pa**2)**n, f=x=>C*(pr**2-x**2)**n;
      return {rows:[['n','',n],['C (fit)|C (ajuste)','Mscf/d/psi²ⁿ',exp(c)],['C (anchor)|C (anclado)','Mscf/d/psi²ⁿ',C],['A','psi²/(Mscf/d)',r],['D','psi²/(Mscf/d)²',d],['AOF','Mscf/d',f(0)],['Rate|Caudal','Mscf/d',f(pw)]],
        note:n<.5||n>1||r<0||d<0?'Review nonphysical coefficients.|Revise los coeficientes no físicos.':'',plot:['Pwf','psia','q','Mscf/d',sweep(0,pr,f)]};
    });
  add(1,'19–21','gas-pseudo','Gas pseudopressure and rate-dependent skin|Seudopresión de gas y daño por caudal',
    'Enter pressure and μZ between flowing and reservoir pressures, in ascending order. Integrate by trapezoids.|Indique presión y μZ entre fondo y yacimiento en orden ascendente. Integración trapezoidal.',
    'Δm = ∫2p/(μZ) dp, q (ln(re/rw) − 0.75 + S + Dq) = kh Δm / (1422 T(R))',
    {table:['p (psia), μZ (cP)','text','1800,0.016\n2300,0.018\n3200,0.023'],T,k,h,re,rw,S,d:field('D','d/Mscf',.0001)},
    ({table,T,k,h,re,rw,S,d})=>{
      const a=pairs(table);let m=0;
      a.forEach(([p,z],i)=>{check(p>0&&z>0);if(i){const [l,y]=a[i-1];check(p>l);m+=(p-l)*(p/z+l/y);}});
      const r=log(re/rw)-.75+S,c=k*h*m/(1422*(T+459.67));check(r>0&&re>rw);
      const q=2*c/(r+sqrt(r*r+4*d*c));
      return {rows:[['Δm','psi²/cP',m],['Gas rate|Caudal de gas','Mscf/d',q],['Dq','',d*q]]};
    });
  add(1,'22–24','future-ipr','Vogel and Fetkovich depletion|Agotamiento con Vogel y Fetkovich',
    'Saturated oil. Scale maximum rate by the square of the pressure ratio, holding viscosity and FVF fixed.|Aceite saturado. El caudal máximo varía con el cuadrado de la relación de presión a viscosidad y factor volumétrico constantes.',
    'V(r) = 1 − 0.2r − 0.8r², qV = qt V(pw/pf) (pf/pr)²/V(pt/pr), qF = qt (pf² − pw²)/(pr² − pt²)',
    {pr,pt:P('Test pressure|Presión de prueba',2200),qt:positive('Test rate|Caudal de prueba','STB/d',700),pf:P('Future pressure|Presión futura',2400),pw},
    ({pr,pt,qt,pf,pw})=>{
      check(pt<pr&&pf<=pr&&pw<pf);
      const v=r=>1-.2*r-.8*r*r,q=x=>qt*v(x/pf)*(pf/pr)**2/v(pt/pr);
      return {rows:[['Vogel','STB/d',q(pw)],['Fetkovich (n=1)','STB/d',qt*(pf*pf-pw*pw)/(pr*pr-pt*pt)],['Vogel AOF','STB/d',q(0)]],plot:['Pwf','psia','Vogel','STB/d',sweep(0,pf,q)]};
    });
  add(2,'2–6','wellhead','Gas wellhead to sandface|Del cabezal al fondo de un pozo de gas',
    'Single gas phase, mean Z and temperature. Integrate density and Darcy friction down a vertical tubing string.|Gas monofásico con Z y temperatura medias. Integre densidad y fricción de Darcy hasta el fondo.',
    'dp/dz = [ρ + f ρ v²/(2 gc D)]/144, v = qsc Bg/A',
    {p:P('Wellhead pressure|Presión de cabezal',900),qg,sg,T,Z,D,length,ff:field('Darcy f','',.018,0,.2),pr},
    ({p,qg,sg,T,Z,D,length,ff,pr})=>{
      const points=[[0,p]];
      for(let j=1;j<=200;j++){
        const den=rhoG(p,T,Z,sg),v=qg*1000*.02827*Z*(T+459.67)/p/(86400*area(D));
        p+=length/200*den*(1+ff*v*v/(2*gc*D/12))/144;points.push([j*length/200,p]);
      }
      return {rows:[['Pwf','psia',p],['Drawdown|Abatimiento','psi',pr-p]],plot:['Depth|Profundidad','ft','P','psia',points]};
    });
  add(2,'8–12','gas-forecast','Dry gas depletion and rate forecast|Agotamiento y pronóstico de gas seco',
    'Closed tank, constant Z, no water influx. Initial deliverability declines at fixed backpressure. Daily forward steps.|Tanque cerrado, Z constante, sin entrada de agua. Contrapresión fija y pasos diarios.',
    'p/Z = (pi/Zi)(1 − Gp/G), q = qi [(p² − pw²)/(pi² − pw²)]ⁿ',
    {pr,pw,qg,G:positive('Gas in place|Gas original','Mscf',2e6),n:field('Exponent|Exponente','',.8,.5,1),days:field('Forecast|Pronóstico','d',365,1,73049)},
    ({pr,pw,qg,G,n,days})=>{
      check(pr>pw&&Number.isInteger(days));let gp=0,p=pr,q=qg;const points=[[0,q]];
      for(let i=1;i<=days;i++){
        gp=Math.min(G*(1-pw/pr),gp+q);p=pr*(1-gp/G);q=qg*Math.max(0,(p*p-pw*pw)/(pr*pr-pw*pw))**n;
        if(i%Math.ceil(days/500)===0||i===days)points.push([i,q]);
      }
      return {rows:[['Gp','Mscf',gp],['Pressure|Presión','psia',p],['Final rate|Caudal final','Mscf/d',q],['Recovery|Recuperación','%',100*gp/G]],plot:['Time|Tiempo','d','Gas','Mscf/d',points]};
    });
  add(2,'13–14','corey','Relative permeability and water fraction|Permeabilidad relativa y fracción de agua',
    'Corey endpoints with two immiscible phases. Neglect gravity and capillarity.|Extremos de Corey para dos fases inmiscibles. Sin gravedad ni capilaridad.',
    's = (Sw − Swi)/(1 − Swi − Sor), krw = kw sⁿ, kro = ko (1−s)ᵐ, fw = λw/(λw+λo)',
    {sw:fraction('Sw',.5),wi:fraction('Swi',.2),or:fraction('Sor',.2),kw:fraction('krw max',.35),ko:fraction('kro max',.9),n:positive('n','',2),m:positive('m','',2),mu,uw:positive('μw','cP',.6)},
    ({sw,wi,or,kw,ko,n,m,mu,uw})=>{
      check(wi+or<1&&sw>=wi&&sw<=1-or&&kw*ko>0);
      const s=x=>Math.min(1,Math.max(0,(x-wi)/(1-wi-or))),w=x=>kw*s(x)**n,o=x=>ko*(1-s(x))**m,fw=x=>100*w(x)/uw/(w(x)/uw+o(x)/mu);
      return {rows:[['krw','',w(sw)],['kro','',o(sw)],['fw','%',fw(sw)]],plot:['Sw','','fw','%',sweep(wi,1-or,fw)]};
    });
  add(2,'15–18','slip','Superficial velocities and slip|Velocidades superficiales y deslizamiento',
    'Both rates at flowing conditions. Enter measured in-situ liquid holdup.|Ambos caudales a condiciones de flujo. Introduzca la retención de líquido medida.',
    'js = Q/A, vL = jL/HL, vG = jG/(1 − HL), slip = vG − vL',
    {D,rate,gv:positive('In-situ gas|Gas in situ','ft³/s',1),H:field('HL','',.4,.0001,.9999)},
    ({D,rate,gv,H})=>{
      const jl=rate*bbl/86400/area(D),jg=gv/area(D);
      return {rows:[['jL','ft/s',jl],['jG','ft/s',jg],['vL','ft/s',jl/H],['vG','ft/s',jg/(1-H)],['No-slip fraction|Fracción sin deslizamiento','',jl/(jl+jg)],['Slip|Deslizamiento','ft/s',jg/(1-H)-jl/H]]};
    });
  add(3,'2–7','pipe','Single-phase liquid traverse|Perfil monofásico de líquido',
    'Darcy friction with the Haaland approximation for turbulent flow. Positive elevation is uphill.|Fricción de Darcy con Haaland en flujo turbulento. Elevación positiva al ascender.',
    'Re = ρvD/μ, Δp = ρ(Δz + f L v²/(2 gc D))/144',
    {D,length,rate,rho,mu,eps:field('Roughness|Rugosidad','in',.0006),dz:field('Elevation change|Desnivel','ft',20,-1e6)},
    ({D,length,rate,rho,mu,eps,dz})=>{
      check(abs(dz)<=length&&eps/D<.1);
      const v=rate*bbl/(86400*area(D)),r=rho*v*D/(12*mu*.000671969),
        f=r<2300?64/r:(-1.8*Math.log10((eps/D/3.7)**1.11+6.9/r))**-2,
        dp=f*length*12/D*rho*v*v/(2*gc*144);
      return {rows:[['v','ft/s',v],['Re','',r],['Darcy f','',f],['Friction|Fricción','psi',dp],['Total','psi',dp+rho*dz/144]],note:r>=2300&&r<4000?'Transitional flow, friction uncertain.|Flujo de transición con fricción incierta.':''};
    });
  const p1=P('Inlet pressure|Presión de entrada',800),p2=P('Outlet pressure|Presión de salida',600);
  add(3,'8–14, 21–24','linepack','Gas linepack and inventory balance|Inventario y balance de gas',
    'Isothermal line, constant Z and linear squared-pressure profile. Compare actual meter totals with the change in inventory.|Línea isotérmica, Z constante y perfil lineal de presión al cuadrado. Compare medición y cambio de inventario.',
    'pavg = 2(p1²+p1 p2+p2²)/[3(p1+p2)], Vsc = AL pavg/(0.02827 Z T), residual = in − out − ΔVsc',
    {D,length,p1,p2,T,Z,old:P('Previous mean|Media anterior',650),net:field('Inlet minus outlet|Entrada menos salida','Mscf',1,-1e9)},
    ({D,length,p1,p2,T,Z,old,net})=>{
      const avg=2*(p1*p1+p1*p2+p2*p2)/(3*(p1+p2)),v=area(D)*length/(.02827*Z*(T+459.67)*1000);
      return {rows:[['Mean pressure|Presión media','psia',avg],['Inventory|Inventario','Mscf',avg*v],['Inventory change|Variación de inventario','Mscf',(avg-old)*v],['Residual|Residuo','Mscf',net-(avg-old)*v]],note:'Meter offsets and temperature changes can create an imbalance.|Los errores de medición y los cambios de temperatura pueden causar desequilibrios.'};
    });
  add(3,'15–20','choke','Critical gas flow and velocity screen|Flujo crítico de gas y velocidad',
    'Ideal isentropic restriction, constant Z correction. Enter the project velocity coefficient in field units. Screening only.|Restricción isentrópica ideal con Z constante. Introduzca el coeficiente de velocidad en unidades de campo. Solo evaluación preliminar.',
    'r* = [2/(γ+1)]^(γ/(γ−1)), G² = 2ρpγ(r^(2/γ)−r^((γ+1)/γ))/(γ−1), ve = C/√ρ',
    {p1,p2,T,Z,sg,D,d:positive('Orifice|Orificio','in',.4),cd:fraction('Cd',.85),a:field('γ','',1.3,1.01,2),c:positive('C','',100)},
    ({p1,p2,T,Z,sg,D,d,cd,a,c})=>{
      check(p2<p1&&d<D);const crit=(2/(a+1))**(a/(a-1)),r=Math.max(crit,p2/p1),den=rhoG(p1,T,Z,sg),
      mass=cd*area(d)*sqrt(2*gc*den*p1*144*a*(r**(2/a)-r**((a+1)/a))/(a-1));
      return {rows:[['Critical ratio|Relación crítica','',crit],['Choked|Crítico','',p2/p1<=crit?'Yes|Sí':'No'],['Gas','Mscf/d',mass*86.4/(.0764*sg)],['Line velocity|Velocidad en línea','ft/s',mass/(den*area(D))],['Reference velocity|Velocidad de referencia','ft/s',c/sqrt(den)]]};
    });
  add(3,'25–39','blockage','Partial blockage and location|Obstrucción parcial y ubicación',
    'Fixed flow and friction factor. Enter the blocked length fraction and mean shut-in pressure after liquid equalization. Model a localized extra loss.|Flujo y fricción constantes. Indique la fracción de longitud obstruida y presión media del líquido al equilibrarse. Se supone una pérdida localizada.',
    'R = Δp/Δp₀ = 1 + x[(D/d)⁵ − 1], X/L = (pavg − p2 − Δp₀/2)/(Δp − Δp₀)',
    {D,length,p1,p2,avg:P('Equilibrated mean|Media en equilibrio',720),clean:positive('Clean pressure loss|Pérdida sin obstrucción','psi',100),x:field('Blocked fraction|Fracción obstruida','',.1,.0001,1)},
    ({D,length,p1,p2,avg,clean,x})=>{
      check(p1-p2>clean);
      const pos=(avg-p2-clean/2)/(p1-p2-clean),d=D/(1+((p1-p2)/clean-1)/x)**.2;
      return {rows:[['Effective ID|Diámetro efectivo','in',d],['Area loss|Pérdida de área','%',100*(1-(d/D)**2)],['Distance from inlet|Distancia desde entrada','ft',pos>=0&&pos<=1?pos*length:null]],note:'Diameter and location are separate idealizations. A blank location means incompatible pressures.|Diámetro y posición son idealizaciones independientes. Una posición vacía indica presiones incompatibles.'};
    });
  add(4,'1–8','leak','Steady gas loss reconciliation|Conciliación de pérdidas de gas',
    'Use synchronized flow averages and a calibrated clean-line resistance. One hypothetical offtake, uniform resistance, no packing.|Promedios sincronizados y resistencia calibrada. Una extracción hipotética, resistencia uniforme y sin acumulación.',
    'p₁² − p₂² = R [x qi² + (1−x) qo²], Qloss = qi−qo',
    {p1,p2,qi:positive('Inlet flow|Caudal de entrada','Mscf/d',2000),qo:positive('Outlet flow|Caudal de salida','Mscf/d',1500),r:positive('R','psi²/(Mscf/d)²',.09),length},
    ({p1,p2,qi,qo,r,length})=>{
      check(p1>p2&&qi>qo);const x=((p1*p1-p2*p2)/r-qo*qo)/(qi*qi-qo*qo);
      return {rows:[['Imbalance|Desequilibrio','Mscf/d',qi-qo],['Implied distance|Distancia inferida','ft',x>=0&&x<=1?x*length:null]],note:'A residual cannot confirm a leak. Check the independent measurements and linepack.|Un residuo no confirma una fuga. Verifique las mediciones independientes y el inventario.'};
    });
  add(4,'9–16','znlf','Zero net liquid flow and bottomhole pressure|Flujo neto de líquido nulo y presión de fondo',
    'Liquid column below the fluid level in an annulus. Integrate upward gas drift with no net liquid flow and no friction.|Columna líquida bajo el nivel del anular. Deriva ascendente del gas sin flujo neto de líquido ni fricción.',
    'α = jg/(C₀ jg + vd), ρm = α ρg + (1−α) ρL, dp/dz = ρm/144',
    {qg,T,Z,sg,rho,p:P('Pressure at fluid level|Presión al nivel del fluido',250),length,C:field('C₀','',1.2,1,2),drift:positive('Drift|Deriva','ft/s',.8),c:positive('Casing ID|Diámetro interior del revestidor','in',6),t:positive('Tubing OD|Diámetro exterior del tubo','in',2.875)},
    ({qg,T,Z,sg,rho,p,length,C,drift,c,t})=>{
      check(c>t);let a=0;const pts=[[0,p]];
      for(let j=1;j<=100;j++){
        const v=qg*1000*.02827*Z*(T+459.67)/p/86400/(area(c)-area(t)),h=v/(C*v+drift);
        a+=h;p+=(rho*(1-h)+h*rhoG(p,T,Z,sg))*length/14400;pts.push([length*j/100,p]);
      }
      return {rows:[['Mean void fraction|Fracción media de gas','%',a],['Bottom pressure|Presión de fondo','psia',p]],plot:['Depth|Profundidad','ft','P','psia',pts]};
    });
  add(4,'17–21','stratified','Stratified flow equilibrium|Equilibrio de flujo estratificado',
    'Solve a horizontal circular pipe with constant Darcy factors for each wall and the gas–liquid interface. The first sign change selects a root.|Tubería circular horizontal con factores de Darcy constantes en las paredes y la interfaz. Se elige la primera raíz.',
    'AL = R²(θ − sinθ cosθ), τ = f ρ v|v|/(8 gc), (τL SL − τi Si)/AL = (τG SG + τi Si)/AG',
    {rho,D,rg:positive('Gas density|Densidad de gas','lb/ft³',2),jl:positive('jL','ft/s',.4),jg:positive('jG','ft/s',10),fl:positive('fL','',.024),fg:positive('fG','',.017),fi:positive('fi','',.02)},
    ({rho,D,rg,jl,jg,fl,fg,fi})=>{
      const r=D/24,A=area(D);
      function state(t){
        const l=r*r*(t-Math.sin(t)*Math.cos(t)),g=A-l,L=2*t*r,G=2*(PI-t)*r,I=2*r*Math.sin(t),vl=jl*A/l,vg=jg*A/g,
        F=fi*rg*(vg-vl)*abs(vg-vl)*I,pl=(fl*rho*vl*vl*L-F)/l,pg=(fg*rg*vg*vg*G+F)/g;
        return {e:pl-pg,H:l/A,dL:4*l/L,dG:4*g/(G+I),gradient:pl/(8*gc*144)};
      }
      let a=.001,b=PI-.001;check(state(a).e*state(b).e<0);
      for(let j=0;j<60;j++){const mid=(a+b)/2;if(state(mid).e>0)a=mid;else b=mid;}
      const m=state(a);
      return {rows:[['HL','',m.H],['Dh,L','ft',m.dL],['Dh,G','ft',m.dG],['Friction gradient|Gradiente de fricción','psi/ft',m.gradient]]};
    });
  add(5,'3–12','slug','Slug length and film balance|Longitud del tapón y balance de película',
    'Empirical Brill length (diameter in inches, velocity in ft/s). Gregory body holdup uses m/s. Check the regime before interpreting results.|Longitud de Brill con diámetro en pulgadas y velocidad en ft/s. La retención de Gregory usa m/s. Verifique el régimen.',
    'ln Ls = −2.663 + 5.441 √ln d + 0.059 ln vm, Hs = 1/[1+(vm/8.66)¹·³⁹], vf = [Hs vm − vt(Hs−Hf)]/Hf',
    {d:field('Diameter|Diámetro','in',8,1,48),vm:positive('Mixture speed|Velocidad de mezcla','ft/s',9),hf:field('Film holdup|Retención de película','',.25,.001,.99),vd:field('Drift velocity|Velocidad de deriva','ft/s',1)},
    ({d,vm,hf,vd})=>{
      const l=exp(-2.663+5.441*sqrt(log(d))+.059*log(vm)),hs=1/(1+(vm*.3048/8.66)**1.39),vt=1.2*vm+vd;check(hs>hf);
      return {rows:[['Ls','ft',l],['Hs','',hs],['Front speed|Velocidad del frente','ft/s',vt],['Film speed|Velocidad de película','ft/s',(hs*vm-vt*(hs-hf))/hf],['Liquid inventory|Inventario líquido','bbl',area(d)*l*hs/bbl]]};
    });
  add(5,'13–22','pig','Pigging surge and riser inventory|Oleada de limpieza e inventario del riser',
    'Estimate swept volume and incremental hydrostatic head for a liquid-filled riser. Constant pig speed and uniform holdup.|Calcule el volumen desplazado y la carga adicional de un riser lleno de líquido. Velocidad y retención uniformes.',
    'V = AL(H₁−H₂), t = L/v, Δp = ρg Δz(1−H₁)/gc',
    {D,length,rho,v:positive('Pig speed|Velocidad del diablo','ft/s',4),before:fraction('Initial holdup|Retención inicial',.4),after:fraction('Residual holdup|Retención residual',.05),z:field('Riser height|Altura del riser','ft',400)},
    ({D,length,rho,v,before,after,z})=>{
      check(before>=after);
      return {rows:[['Surge|Oleada','bbl',area(D)*length*(before-after)/bbl],['Travel time|Tiempo de tránsito','min',length/v/60],['Additional head|Carga adicional','psi',rho*z*(1-before)/144]],note:'Static screen only. A transient simulator is needed for slug timing.|Evaluación estática. La frecuencia de tapones requiere simulación transitoria.'};
    });
  add(5,'23–29','liftgradient','Holdup and pressure gradient|Retención y gradiente de presión',
    'Enter the corrected Hagedorn–Brown chart holdup and Darcy factor for a vertical section. Use Vertical lift for a Beggs–Brill traverse.|Introduzca la retención corregida de la carta Hagedorn–Brown y el factor Darcy para un tramo vertical. Use flujo vertical para el perfil de Beggs–Brill.',
    'ρm = HL ρL + (1−HL) ρG, G = jL ρL + jG ρG, Δp = L[ρm + f G²/(2 gc Dρm)]/144',
    {D,length,rho,rg:positive('Gas density|Densidad de gas','lb/ft³',2),jl:positive('jL','ft/s',.8),jg:positive('jG','ft/s',8),H:fraction('HL',.3),f:positive('Darcy f','',.018)},
    ({D,length,rho,rg,jl,jg,H,f})=>{
      const r=H*rho+(1-H)*rg,F=f*(jl*rho+jg*rg)**2/(2*gc*D/12*r);
      return {rows:[['Mixture density|Densidad de mezcla','lb/ft³',r],['Gravity|Gravedad','psi',length*r/144],['Friction|Fricción','psi',length*F/144],['Total','psi',length*(r+F)/144]],note:'Acceleration excluded.|Se excluye la aceleración.'};
    });
  add(6,'1–10, 12–18','node-table','Nodal match from gradient charts|Ajuste nodal con cartas de gradiente',
    'Paste four fixed-unit columns at increasing rates. Use positive pressure boost for a pump. Find every crossing by linear interpolation.|Pegue cuatro columnas en unidades fijas a caudales crecientes. Use un incremento positivo para una bomba. Se interpolan todos los cruces.',
    'R(q) = Pwf,IPR + ΔPpump − ΔPtubing − ΔPline − Psep',
    {p:P('Separator pressure|Presión de separación',120),boost:field('Pump boost|Incremento de bomba','psi',0),raw:['q (STB/d), Pwf (psia), ΔPtubing (psi), ΔPline (psi)','text','250,3000,2300,25\n500,2600,2000,80\n1000,1900,1800,200\n1400,1350,1900,300']},
    ({p,boost,raw})=>{
      const a=raw.trim().split(/\r?\n/).map(v=>v.trim().split(/[\s,;]+/).map(Number));
      check(a.length>=2&&a.length<=500&&a.every((r,i)=>r.length===4&&r.every(x=>Number.isFinite(x)&&x>=0)&&(!i||r[0]>a[i-1][0])));
      const points=a.map(([q,w,t,l])=>[q,w+boost-t-l-p]),rows=[];
      points.forEach(([q,x],i)=>{
        if(x===0||(i&&x*points[i-1][1]<0)){
          const f=x===0?0:x/(x-points[i-1][1]),v=j=>a[i][j]+f*((a[i-1]??a[i])[j]-a[i][j]);
          rows.push(['q','STB/d',v(0)],['Pwf','psia',v(1)],['Pwh','psia',p+v(3)]);
        }
      });
      return {rows,plot:['q','STB/d','Residual|Residuo','psi',points],note:rows.length?'':'No crossing in the supplied range.|No hay cruce en el intervalo.'};
    });
  add(6,'11–12','annular','Annular flow and suspended weight|Flujo anular y peso suspendido',
    'Concentric tubing, vertical static weight in air. Excludes buoyancy, pressure and dynamic loads. No design certification.|Tubería concéntrica y peso vertical estático en aire. Excluye flotación, presión y cargas dinámicas. Sin certificación de diseño.',
    'A = π(ID² − OD²)/4, Dh = ID − OD, tension = wL + F',
    {c:positive('Casing ID|Diámetro interior del revestidor','in',5),t:positive('Tubing OD|Diámetro exterior del tubo','in',2.875),rate,length,w:positive('Linear weight|Peso lineal','lb/ft',6.4),F:field('Additional load|Carga adicional','lbf',10000),yieldLoad:positive('Joint rating|Capacidad de unión','lbf',145000)},
    ({c,t,rate,length,w,F,yieldLoad})=>{
      check(c>t);const a=area(c)-area(t),load=w*length+F;
      return {rows:[['Flow area|Área de flujo','ft²',a],['Dh','in',c-t],['Velocity|Velocidad','ft/s',rate*bbl/86400/a],['Static tension|Tensión estática','lbf',load],['Static load ratio|Relación de carga estática','%',100*load/yieldLoad]]};
    });
  add(7,'2–8, 10–14','well-test','Well test normalization and meter factor|Normalización de prueba y factor de medición',
    'Scale a sample to a 24-hour rate. Deduct water before oil shrinkage. Compare with the prior test.|Normalice a 24 horas. Descuente el agua antes de la contracción. Compare con la prueba previa.',
    'QL = 24 N/(K t), qo = QL (1−fw) SF, GOR = 1000 qg/qo',
    {n:positive('Pulses|Pulsos','',20000),K:positive('Meter factor|Factor del medidor','pulses/bbl',100),t:field('Test time|Duración de prueba','h',4,.01,720),wc:fraction('Water fraction|Fracción de agua',.25),sf:fraction('Shrinkage factor|Factor de contracción',.92),qg,prev:positive('Previous oil|Aceite anterior','STB/d',850)},
    ({n,K,t,wc,sf,qg,prev})=>{
      const l=24*n/(K*t),o=l*(1-wc)*sf;
      return {rows:[['Gross|Bruto','bbl/d',l],['Stock oil|Aceite en tanque','STB/d',o],['Water|Agua','bbl/d',l*wc],['GOR','scf/STB',o?1000*qg/o:null],['Oil change|Cambio de aceite','%',100*(o/prev-1)]]};
    });
  add(7,'15–18','dp-meter','Orifice and Venturi metering|Medición por orificio y Venturi',
    'Single-phase flow. Use a calibrated discharge coefficient and an expansion factor of one for liquids.|Flujo monofásico. Use coeficiente calibrado y un factor de expansión igual a uno para líquidos.',
    'Q = Cd Y A₂ √[2 gc Δp/(ρ (1−β⁴))]',
    {D,d:positive('Throat|Garganta','in',2),rho,dp:positive('Differential|Diferencial','psi',3),cd:fraction('Cd',.61),Y:fraction('Y',1)},
    ({D,d,rho,dp,cd,Y})=>{
      check(D>d&&Y*cd>0);const q=cd*Y*area(d)*sqrt(2*gc*dp*144/(rho*(1-(d/D)**4)));
      return {rows:[['β','',d/D],['Line volume|Volumen en línea','ft³/s',q],['Daily volume|Volumen diario','bbl/d',q*86400/bbl],['Mass flow|Flujo másico','lb/min',60*q*rho]]};
    });
  add(7,'19–32','meter-qc','Meter cross-check|Comparación de medidores',
    'Compare simultaneous readings of one liquid stream. Fixed calibration for vortex frequency. Times are acoustic transit times.|Compare lecturas simultáneas de una corriente líquida. Frecuencia de vórtice calibrada. Tiempos de tránsito acústico.',
    'QC = ṁ/ρ, vUS = L(1/td−1/tu)/(2 cos θ), QV = f/K',
    {D,rho,mass:positive('Mass flow|Flujo másico','lb/min',720),path:positive('Path length|Trayectoria','ft',.5),theta:field('Beam angle|Ángulo del haz','°',45,0,89),tu:positive('Upstream|Aguas arriba','μs',100.04),td:positive('Downstream|Aguas abajo','μs',99.96),f:positive('Frequency|Frecuencia','Hz',30),K:positive('K','pulses/ft³',130)},
    ({D,rho,mass,path,theta,tu,td,f,K})=>{
      check(tu>td);const q=mass/rho/60,v=path*1e6*(1/td-1/tu)/(2*Math.cos(theta*PI/180)),u=area(D)*v;
      return {rows:[['Coriolis','ft³/s',q],['Ultrasonic|Ultrasónico','ft³/s',u],['Vortex|Vórtice','ft³/s',f/K],['US deviation|Desviación US','%',100*(u/q-1)],['Vortex deviation|Desviación de vórtice','%',100*(f/K/q-1)]]};
    });
  if(typeof module!=='undefined')module.exports=items;
  else (window.OilCourse ||= []).push(...items);
})();
