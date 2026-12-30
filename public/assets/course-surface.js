'use strict';
/*
 * PETR 5316, days 8–13. Each workflow is a pure screening calculation.
 * The course runner validates finite scalar ranges in the declared field
 * units. Cross-input checks and fixed-unit table validation live here.
 * These functions cannot read assets, change production or command equipment.
 * See docs/course-surface.md for derivations, unit conventions and limits.
 */
(() => {
  const items = [];
  const add = (day, pages, id, title, help, equation, inputs, run) =>
    items.push({day:String(day), pages, id, title, help, equation, inputs, run});
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const whole = (...x) => check(x.every(Number.isInteger),
    'Use whole numbers for counts.|Use números enteros para las cantidades de elementos.');
  const series = (lo, hi, f) => Array.from({length:41}, (_, i) => {
    const x = lo + (hi-lo)*i/40;
    return [x, f(x)];
  });
  const sum = xs => xs.reduce((a,b) => a+b,0);
  // Tables deliberately use decimal points, no thousands separators. Reject
  // incomplete spreadsheet cells instead of silently substituting a zero.
  function table(text, n, minRows = 1, maxRows = 80) {
    const lines = text.trim().split(/\r?\n/);
    check(lines.length >= minRows && lines.length <= maxRows && text.length <= 20000,
      `Enter ${minRows}–${maxRows} data rows.|Ingrese de ${minRows} a ${maxRows} filas de datos.`);
    return lines.map((s,i) => {
      const v = s.split(/[,;\t]/).map(x=>x.trim());
      check(v.length === n && v.every(x=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x)
          && Math.abs(+x)<=1e12 && (+x===0 || Math.abs(+x)>=1e-12) && +x >= 0),
        `Row ${i+1} needs ${n} valid numbers. Check signs and separators.|La fila ${i+1} requiere ${n} números válidos. Revise los signos y separadores.`);
      return v.map(Number);
    });
  }
  const tvd = ['True vertical depth|Profundidad vertical verdadera','ft',8000,1,50000];
  const eff = ['Efficiency|Eficiencia','%',80,1,100];
  const liquid = ['Liquid at inlet|Líquido en la entrada','bbl/d',3000,0,1e7];
  const psi = 6894.757293168, foot = 0.3048, ft3 = 0.158987294928/foot**3;
  const standard = 60+459.67;
  const pIn = ['Suction pressure|Presión de succión','psia',100,1,20000];
  const pOut = ['Discharge pressure|Presión de descarga','psia',240,1,20000];
  const temp = ['Inlet temperature|Temperatura de entrada','°F',100,-100,600];
  const higher = (a,b) => check(a>b,'Discharge pressure must exceed suction pressure.|La presión de descarga debe superar la de succión.');
  const power = (q,dp) => q*ft3*dp*144/(86400*550); // bbl/d × psi → hydraulic hp

  // Compare the principal stresses without assigning a preferred plane in a tie.
  add(8,'3–11','stress-plane','Fracture plane and core test|Plano de fractura y ensayo de núcleo',
    'Enter compressive principal stresses and positive strain magnitudes from a uniaxial test. A tensile opening is normal to the least stress in ideal intact rock.|Ingrese esfuerzos principales compresivos y magnitudes positivas de deformación de un ensayo uniaxial. En roca intacta ideal la apertura es normal al esfuerzo mínimo.',
    'E = σ/εa, ν = εt/εa, G = E/[2(1+ν)], σmin = min(σx, σy, σz)',
    {x:['X stress|Esfuerzo X','psi',7000,0,1e6], y:['Y stress|Esfuerzo Y','psi',6000,0,1e6],
      z:['Vertical stress|Esfuerzo vertical','psi',8200,0,1e6],s:['Applied axial stress|Esfuerzo axial aplicado','psi',2500,1,1e6],
      a:['Axial shortening|Acortamiento axial','με',500,1,1e5], t:['Lateral expansion|Expansión lateral','με',125,0,1e5]},
    ({x,y,z,s,a,t})=>{
      const E=s*1e6/a, nu=t/a, stress=[x,y,z], low=Math.min(...stress);
      check(nu<0.5,'Check the strains. Poisson ratio must be below 0.5.|Revise las deformaciones. La relación de Poisson debe ser inferior a 0.5.');
      return {rows:[['Young modulus|Módulo de Young','psi',E],['Poisson ratio|Relación de Poisson','',nu],
        ['Shear modulus|Módulo de corte','psi',E/(2*(1+nu))],['Minimum stress|Esfuerzo mínimo','psi',low]],
        note:stress.filter(p=>p===low).length>1 ? 'Equal minimum stresses leave the plane unresolved.|Los esfuerzos mínimos iguales no definen un plano único.'
          : ['Vertical YZ plane|Plano vertical YZ','Vertical XZ plane|Plano vertical XZ','Horizontal XY plane|Plano horizontal XY'][stress.indexOf(low)]};
    });

  add(8,'9–12','sonic-closure','Sonic logs and closure stress|Registros sónicos y esfuerzo de cierre',
    'Use paired slowness and bulk density at one depth. Isotropic dynamic moduli and uniaxial strain with Biot coefficient 1, no tectonic stress. Compare with a closure test.|Use lentitudes y densidad volumétrica a la misma profundidad. Módulos dinámicos isotrópicos y deformación uniaxial con Biot igual a 1, sin esfuerzo tectónico. Compare con una prueba de cierre.',
    'R = Δts/Δtp, ν = (R²−2)/(2R²−2), G = ρVs², E = 2G(1+ν), σh = Pp + ν(σv−Pp)/(1−ν)',
    {dtp:['P slowness|Lentitud P','μs/ft',65,10,500],dts:['S slowness|Lentitud S','μs/ft',115,15,1200],
      rho:['Bulk density|Densidad volumétrica','lb/ft³',153,30,300],tvd,
      grad:['Overburden gradient|Gradiente de sobrecarga','psi/ft',1.04,0.1,2],p:['Pore pressure|Presión de poro','psig',3600,0,60000]},
    ({dtp,dts,rho,tvd,grad,p})=>{
      const r=(dts/dtp)**2, vs=1e6/dts, sv=tvd*grad;
      check(r>=2 && p<sv,'Check sonic ratio and effective overburden.|Revise la relación sónica y la sobrecarga efectiva.');
      const nu=(r-2)/(2*r-2), G=rho*0.45359237/foot**3*(vs*foot)**2/psi, sh=p+(sv-p)*nu/(1-nu);
      return {rows:[['P velocity|Velocidad P','ft/s',1e6/dtp],['S velocity|Velocidad S','ft/s',vs],
        ['Poisson ratio|Relación de Poisson','',nu],['Dynamic shear modulus|Módulo dinámico de corte','psi',G],
        ['Dynamic Young modulus|Módulo dinámico de Young','psi',2*G*(1+nu)],
        ['Overburden stress|Esfuerzo de sobrecarga','psi',sv],['Minimum horizontal stress|Esfuerzo horizontal mínimo','psi',sh],
        ['Closure gradient|Gradiente de cierre','psi/ft',sh/tvd]]};
    });

  add(8,'12–14','step-test','Step-rate and shut-in test|Prueba escalonada y cierre',
    'Paste stabilized bottomhole steps in increasing rate order. Least-squares lines on either side of each candidate break estimate fracture extension. Enter independent closure and shut-in picks.|Pegue pasos estabilizados de fondo por caudal creciente. Dos rectas por mínimos cuadrados estiman la extensión de la fractura. Ingrese selecciones independientes de cierre e ISIP.',
    'P = a + bq, q* = (a₂−a₁)/(b₁−b₂), Pnet = ISIP − Pc',
    {points:['Rate (bbl/min), BHP (psig) per row|Caudal (bbl/min), presión de fondo (psig) por fila','text','1,4100\n2,4550\n3,5000\n4,5450\n5,5550\n6,5650\n7,5750\n8,5850'],
      tvd,isip:['Bottomhole ISIP|ISIP de fondo','psig',5500,1,60000],pc:['Closure pressure|Presión de cierre','psig',5100,1,60000]},
    ({points,tvd,isip,pc})=>{
      const p=table(points,2,6);
      check(pc<=isip && p.every(([q],i)=>!i||q>p[i-1][0]),'Use strictly increasing rates and closure ≤ ISIP.|Use caudales estrictamente crecientes y cierre ≤ ISIP.');
      const line=data=>{
        const x=sum(data.map(v=>v[0]))/data.length, y=sum(data.map(v=>v[1]))/data.length;
        const b=sum(data.map(([q,v])=>(q-x)*(v-y)))/sum(data.map(([q])=>(q-x)**2));
        return {b,a:y-b*x,sse:sum(data.map(([q,v])=>(v-y-b*(q-x))**2))};
      };
      let best;
      for(let i=3;i<=p.length-3;i++){
        const l=line(p.slice(0,i)), r=line(p.slice(i)), q=(r.a-l.a)/(l.b-r.b), sse=l.sse+r.sse;
        if(l.b>r.b+1e-8 && r.b>=0 && q>=p[i-1][0]-1e-8 && q<=p[i][0]+1e-8 && (!best||sse<best.sse)) best={q,sse,ext:l.a+l.b*q};
      }
      check(best,'No in-range slope reduction. Check step stability or add samples.|No hay una reducción de pendiente válida. Revise la estabilidad o añada muestras.');
      return {rows:[['Break rate|Caudal de cambio','bbl/min',best.q],['Extension pressure|Presión de extensión','psig',best.ext],
        ['Fit RMS residual|Residuo RMS del ajuste','psi',Math.sqrt(best.sse/p.length)],
        ['Closure gradient|Gradiente de cierre','psi/ft',pc/tvd],['Net shut-in pressure|Presión neta al cierre inicial','psi',isip-pc]],
        plot:['Rate|Caudal','bbl/min','Bottomhole pressure|Presión de fondo','psig',p]};
    });

  add(8,'15–17','frac-power','Hydraulic horsepower and discharge lines|Potencia hidráulica y líneas de descarga',
    'Equal split across parallel lines. Compare against entered line data. Excludes pulsation, friction, fatigue and pressure protection.|Reparto uniforme en líneas paralelas. Compare con los datos de línea ingresados. Se excluyen pulsaciones, fricción, fatiga y protección de presión.',
    'HHP ≈ ΔP Q / 40.8, v = Q/(nA), Pshaft = HHP/η',
    {q:['Total rate|Caudal total','bbl/min',42,0.01,1e4],dp:['Pump differential|Diferencial de bomba','psi',6400,1,1e5],eff,
      n:['Parallel lines|Líneas paralelas','',3,1,100],d:['Inside diameter|Diámetro interno','in',2.75,0.1,36],
      limit:['Entered limit per line|Límite por línea ingresado','bbl/min',18,0.1,500]},
    ({q,dp,eff,n,d,limit})=>{
      whole(n);
      return {rows:[['Hydraulic power|Potencia hidráulica','hp',q*dp/40.8],['Shaft power|Potencia al eje','hp',q*dp/40.8*100/eff],
        ['Rate per line|Caudal por línea','bbl/min',q/n],['Mean velocity|Velocidad media','ft/s',q*ft3/(60*n*Math.PI*(d/24)**2)],
        ['Rate margin per line|Margen de caudal por línea','bbl/min',limit-q/n]]};
    });

  add(8,'18–26','proppant-qc','Proppant sieve and crush test|Tamizado y trituración del apuntalante',
    'One sieve per row, largest opening first. Include pan as zero. Enter retained masses in one common unit and measured fines after loading.|Una fila por tamiz en orden de abertura decreciente. Use cero para la bandeja. Masas retenidas en una misma unidad y finos medidos después de aplicar carga.',
    'Passing = 100(1 − Σmretained/Σm), D50 via log d, fines = 100 mf/m0',
    {sieves:['Opening (mm), mass (g)|Abertura (mm), masa (g)','text','1.18,0\n0.85,2\n0.60,24\n0.50,37\n0.425,31\n0.30,5\n0,1'],
      hi:['Top opening|Abertura máxima','mm',0.85,0.001,30],lo:['Bottom opening|Abertura mínima','mm',0.425,0.001,30],
      mass:['Crush sample|Muestra de trituración','g',40,0.001,10000],fines:['Generated fines|Finos generados','g',1.2,0,10000]},
    ({sieves,hi,lo,mass,fines})=>{
      const d=table(sieves,2,3), m=sum(d.map(r=>r[1]));
      check(hi>lo && d.some(r=>r[0]===hi) && d.some(r=>r[0]===lo) && m>0 && d.at(-1)[0]===0 && fines<=mass && d.every(([x],i)=>!i||x<d[i-1][0]),
        'Check descending openings, both bounds, pan and masses.|Revise aberturas decrecientes, ambos límites, bandeja y masas.');
      let passed=0, d50=null;
      const plot=d.reverse().map(([x,v])=>{const y=passed; passed+=v*100/m;return [x,y];}).slice(1);
      for (let i=1;i<plot.length;i++){
        const [a,u]=plot[i-1],[b,v]=plot[i];
        if (u<=50 && v>=50 && v>u) d50=a*(b/a)**((50-u)/(v-u));
      }
      const pass=x=>plot.find(row=>row[0]===x)[1];
      return {rows:[['Oversize|Sobretamaño','%',100-pass(hi)],['Within bounds|Dentro de límites','%',pass(hi)-pass(lo)],
        ['Undersize|Bajo tamaño','%',pass(lo)],['Median diameter|Diámetro mediano','mm',d50],
        ['Fines after crush|Finos tras trituración','%',100*fines/mass]],plot:['Opening|Abertura','mm','Passing|Pasante','%',plot]};
    });

  add(9,'3–9','gel-rheology','Gel rheology and foam quality|Reología del gel y calidad de espuma',
    'Use two measured shear stresses at distinct shear rates. Foam mass quality and gas volume fraction use actual flow at common conditions.|Use dos esfuerzos cortantes medidos a distintas tasas de corte. La calidad másica y la fracción volumétrica usan caudales reales en las mismas condiciones.',
    'τ=Kγⁿ, n=ln(τ₂/τ₁)/ln(γ₂/γ₁), μapp=Kγⁿ⁻¹, x=ρgQg/(ρgQg+ρlQl)',
    {g1:['Low shear rate|Tasa de corte baja','1/s',100,0.001,1e6],g2:['High shear rate|Tasa de corte alta','1/s',500,0.001,1e6],
      t1:['Low-rate stress|Esfuerzo a tasa baja','Pa',12,0.001,1e6],t2:['High-rate stress|Esfuerzo a tasa alta','Pa',29,0.001,1e6],
      g:['Evaluation rate|Tasa de evaluación','1/s',170,0.001,1e6],q:['Gas|Gas','bbl/min',15,0,1e4],l:['Liquid|Líquido','bbl/min',5,0.01,1e4],
      rg:['Gas density|Densidad de gas','lb/ft³',4,0.001,100],rl:['Liquid density|Densidad de líquido','lb/ft³',63,1,180]},
    ({g1,g2,t1,t2,g,q,l,rg,rl})=>{
      check(g2>g1 && t2>t1 && rl>rg,'Check shear points and phase densities.|Verifique los puntos de corte y las densidades de fase.');
      const n=Math.log(t2/t1)/Math.log(g2/g1);
      check(n>=0.05 && n<=2,'Power-law exponent outside 0.05–2.|Exponente de la ley de potencia fuera de 0.05–2.');
      const k=t1/g1**n, mu=x=>1000*k*x**(n-1);
      return {rows:[['Flow index|Índice de flujo','',n],['Consistency|Consistencia','Pa·sⁿ',k],['Apparent viscosity|Viscosidad aparente','cP',mu(g)],
        ['Foam gas mass fraction|Fracción másica de gas','%',100*q*rg/(q*rg+l*rl)],['Gas volume fraction|Fracción volumétrica de gas','%',100*q/(q+l)]],
        plot:['Shear rate|Tasa de corte','1/s','Apparent viscosity|Viscosidad aparente','cP',series(g1,g2,mu)]};
    });

  add(9,'11–17','frac-contact','Fracture contact, conductivity and skin|Contacto, conductividad y daño de fractura',
    'Use two pack tests to interpolate permeability at effective closure stress. Contact counts both faces on both wings. The skin bound assumes one highly conductive vertical fracture. Additional fractures contribute only to geometric totals.|Interpole la permeabilidad al esfuerzo efectivo de cierre entre dos pruebas de empaque. Se cuentan ambas caras y alas. El límite del daño supone una sola fractura vertical de alta conductividad. Las demás solo contribuyen a los totales geométricos.',
    'A = 4Nxh, Fcd = kf w/(kx), rw′ ≈ x/2, S∞ ≈ ln(2rw/x)',
    {n:['Fractures|Fracturas','',10,1,1e4],x:['Half-length|Semilongitud','ft',500,1,1e5],h:['Height|Altura','ft',100,1,1e4],
      w:['Propped width|Ancho apuntalado','in',0.2,0.001,50],rw:['Well radius|Radio del pozo','ft',0.33,0.01,5],
      stress:['Effective closure stress|Esfuerzo efectivo de cierre','psi',4500,0,50000],tests:['Closure psi, measured pack k (mD)|Cierre psi, permeabilidad medida (mD)','text','3000,150000\n6000,90000'],
      k:['Formation permeability|Permeabilidad de formación','mD',0.1,1e-7,1e6],load:['Proppant per projected area|Apuntalante por área proyectada','lb/ft²',2,0,100]},
    ({n,x,h,w,rw,stress,tests,k,load})=>{
      whole(n);
      check(x>2*rw,'Half-length must exceed well diameter.|La semilongitud debe superar el diámetro del pozo.');
      const [[lo,kl],[hi,kh]]=table(tests,2,2,2);
      check(lo<hi && stress>=lo && stress<=hi && kl>0 && kh>0,'Bracket closure stress with two ordered tests and positive permeability.|Acote el esfuerzo de cierre con dos pruebas ordenadas de permeabilidad positiva.');
      const kf=kl+(kh-kl)*(stress-lo)/(hi-lo), c=kf*w/12, f=c/(k*x), u=Math.log(f);
      // AGH Drilling, Oil, Gas 34(1) (2017), Eq. 9. Restrict to the
      // central interval to avoid extrapolating the fitted rational function.
      const sf=f<0.1||f>100 ? null : Math.log(rw/x)+(1.65-0.328*u+0.11*u*u)/(1+0.18*u+0.064*u*u+0.005*u**3);
      return {rows:[['Rock contact|Contacto de roca','ft²',4*n*x*h],['Proppant|Apuntalante','lb',2*n*x*h*load],
        ['Pack volume|Volumen de empaque','ft³',2*n*x*h*w/12],['Pack conductivity|Conductividad del empaque','md·ft',c],
        ['Dimensionless conductivity|Conductividad adimensional','',f],['Ideal limiting skin per fracture|Daño límite ideal por fractura','',Math.log(2*rw/x)],
        ['Estimated finite skin per fracture|Daño estimado de conductividad finita por fractura','',sf]],
        note:'The ideal bound excludes finite conductivity loss. Finite skin only for Fcd 0.1–100. No propagation model.|El límite ideal excluye pérdidas por conductividad finita. Daño finito solo para Fcd de 0.1 a 100. Sin modelo de propagación.'};
    });

  add(9,'15–17','slot-transport','Settling and slot convection|Sedimentación y convección en ranura',
    'Dilute isolated sphere in a Newtonian fluid. Use one wing and actual slot dimensions. The convection ratio compares viscous and buoyancy gradients.|Esfera aislada en un fluido newtoniano diluido. Use un ala y dimensiones reales de ranura. La razón de convección compara gradientes viscosos y de flotación.',
    'Cd Re² = 4g d³ρΔρ/(3μ²), Nc = 12μ Q/(h Δρ g w³), Δz = vs x h w/Q',
    {d:['Grain diameter|Diámetro de grano','mm',0.45,0.001,10],rho:['Fluid density|Densidad del fluido','lb/ft³',63,5,200],
      solid:['Grain density|Densidad del grano','lb/ft³',165,10,500],mu:['Viscosity|Viscosidad','cP',40,0.1,1e5],
      q:['Flow per wing|Caudal por ala','bbl/min',10,0.001,1e4],h:['Slot height|Altura de ranura','ft',80,1,1e4],
      w:['Aperture|Abertura','in',0.25,0.001,50],x:['Travel|Recorrido','ft',300,1,1e5]},
    ({d,rho,solid,mu,q,h,w,x})=>{
      check(solid>rho && w*25.4>d,'Check grain density and clearance.|Revise la densidad del grano y la holgura.');
      const r=rho*0.45359237/foot**3, dr=(solid/rho-1)*r, m=mu/1000, a=w*0.0254, D=d/1000, g=9.80665;
      const target=4*g*D**3*r*dr/(3*m*m);
      // Schiller–Naumann drag to Re ≈ 1,000, then constant Cd = 0.44.
      let lo=0,hi=2e5;
      for(let i=0;i<90;i++){
        const re=(lo+hi)/2;
        if(Math.max(24*re*(1+0.15*re**0.687),0.44*re**2)<target)lo=re;else hi=re;
      }
      check(hi<2e5,'Particle Reynolds number exceeds the drag range.|El Reynolds de partícula supera el intervalo de arrastre.');
      const v=hi*m/(r*D)/foot, u=q*ft3/60/(h*w/12), nc=12*m*u*foot/(dr*g*a*a);
      return {rows:[['Particle Reynolds|Reynolds de partícula','',hi],['Terminal settling speed|Velocidad terminal de sedimentación','ft/s',v],
        ['Horizontal velocity|Velocidad horizontal','ft/s',u],['Unbounded vertical fall|Caída vertical libre','ft',v*x/u],['Convection ratio|Razón de convección','',nc]],
        note:nc<1?'Buoyancy gradient dominates this slot estimate.|Predomina el gradiente de flotación.':'Horizontal transport gradient is at least as large as buoyancy.|El gradiente de transporte horizontal iguala o supera al de flotación.'};
    });

  add(9,'18–28','slurry-yield','Slurry yield and tubular differential|Rendimiento de lechada y diferencial tubular',
    'Mass of solids per gallon of clean carrier. Use pressure and density outside the tubing or casing at the same datum. Static columns omit friction and all pipe strength checks.|Masa de sólidos por galón de fluido limpio. Use presión y densidad exteriores a la misma referencia. Columnas estáticas sin fricción ni evaluación de resistencia.',
    'Y = 1 + C/ρs, ρmix = (ρf+C)/Y, ΔP = Pwh−Pann+0.052 TVD (ρmix−ρout)',
    {fluid:['Clean carrier|Fluido limpio','lb/gal',8.43,1,30],sand:['Solid density|Densidad de sólido','lb/gal',22.1,1,80],
      c:['Added solids per clean gallon|Sólidos por galón limpio','lb/gal',8,0,50],v:['Clean volume|Volumen limpio','bbl',200,0,1e6],
      tvd,wh:['Internal surface pressure|Presión interna en superficie','psig',5200,0,50000],ann:['External surface pressure|Presión externa en superficie','psig',500,0,50000],
      ext:['External fluid|Fluido exterior','lb/gal',9,0,30]},
    ({fluid,sand,c,v,tvd,wh,ann,ext})=>{
      const y=1+c/sand, rho=(fluid+c)/y, pi=wh+0.052*tvd*rho, po=ann+0.052*tvd*ext;
      return {rows:[['Yield|Rendimiento','',y],['Mixture density|Densidad de mezcla','lb/gal',rho],['Solids per slurry gallon|Sólidos por galón de mezcla','lb/gal',c/y],
        ['Slurry volume|Volumen de mezcla','bbl',v*y],['Solids mass|Masa de sólidos','lb',42*v*c],
        ['Inside|Interior','psig',pi],['Outside|Exterior','psig',po],['Inside minus outside|Interior menos exterior','psi',pi-po]],
        plot:['Depth|Profundidad','ft','Differential pressure|Presión diferencial','psi',[[0,wh-ann],[tvd,pi-po]]]};
    });

  add(10,'1–11','dead-string','Static column and diversion test|Columna estática y prueba de desvío',
    'Use vertical column lengths and average densities. Compare observed seating counts from a bench test. The diameter ratio alone cannot establish sealing performance.|Use longitudes verticales y densidades medias. Compare conteos observados en una prueba de banco. La relación de diámetros por sí sola no determina el sellado.',
    'Pbh = Pwh + 0.052(ρl Ll + ρg Lg), η = Nseated/Ntested',
    {wh:['Static wellhead pressure|Presión estática de cabeza','psig',300,0,50000],
      l:['Liquid column|Columna de líquido','ft',5500,0,50000],g:['Gas column|Columna de gas','ft',1200,0,50000],
      rl:['Mean liquid density|Densidad media de líquido','lb/gal',8.5,1,30],rg:['Mean gas density|Densidad media de gas','lb/gal',0.3,0,15],
      ball:['Sealer diameter|Diámetro de bola','in',0.875,0.01,5],hole:['Hole diameter|Diámetro de orificio','in',0.4,0.01,5],
      n:['Tested|Ensayadas','',50,1,1e6],seated:['Seated|Asentadas','',42,0,1e6]},
    ({wh,l,g,rl,rg,ball,hole,n,seated})=>{
      whole(n,seated);
      check(seated<=n&&l+g>0 && rl>rg,'Check depths, densities and seating counts.|Revise profundidades, densidades y conteos.');
      return {rows:[['Gas head|Carga de gas','psi',0.052*g*rg],['Liquid head|Carga de líquido','psi',0.052*l*rl],
        ['Pressure at communication depth|Presión a la profundidad de comunicación','psig',wh+0.052*(g*rg+l*rl)],
        ['Sealer to hole ratio|Relación bola/orificio','',ball/hole],['Observed seating|Asentamiento observado','%',100*seated/n]]};
    });

  // Days 10 and 13. Independent A and B contributions, solved three times
  // for the same pressure endpoints to isolate incremental completion losses.
  for (const gas of [false,true]){
    const rate=gas?'Mscf/d':'STB/d';
    add(10,'12–14, 22–23',gas?'gas-completion':'oil-completion',
      gas?'Gas deliverability and gravel pack|Capacidad de gas y empaque de grava':'Oil inflow and gravel pack|Afluencia de aceite y empaque de grava',
      'Single phase, pseudosteady radial inflow. Compare open hole, perforations and gravel in series. Use effective phase permeability and fixed fluid properties. βR follows Tek with positive exponent 10 on the constant.|Flujo radial monofásico pseudoestacionario. Compare agujero descubierto, disparos y grava en serie. Use permeabilidad efectiva de fase y propiedades constantes. La constante de βR de Tek usa exponente positivo 10.',
      (gas?'Pr² − Pwf²':'Pr − Pwf')+' = ΣA q + ΣB q², Sd = (k/kd−1) ln(rd/rw), βR = 2.33×10¹⁰/k^1.2',
      {pr:['Reservoir pressure|Presión de yacimiento','psia',3000,1,30000],pw:['Flowing pressure|Presión de flujo','psia',2400,1,30000],
        mu:['Viscosity|Viscosidad','cP',gas?0.02:2,0.001,10000],
        ...(gas?{sg:['Gas gravity|Densidad relativa del gas','',0.7,0.1,3],z:['Mean Z|Z medio','',0.9,0.1,3],temp:['Temperature|Temperatura','°F',175,-100,600]}:
          {bo:['Oil FVF|Factor volumétrico del aceite','rb/STB',1.2,0.5,5],rho:['In-situ density|Densidad in situ','lb/ft³',48,1,120]}),
        re:['Drainage radius|Radio de drenaje','ft',1000,10,1e6],rw:['Well radius|Radio del pozo','ft',0.33,0.01,5],
        rd:['Damaged radius|Radio dañado','ft',1.5,0.01,1e4],h:['Thickness|Espesor','ft',60,1,5000],hp:['Open interval|Intervalo abierto','ft',40,0.1,5000],
        k:['Horizontal k|k horizontal','mD',30,0.001,1e5],kv:['Vertical k|k vertical','mD',8,0.001,1e5],kd:['Damaged k|k dañada','mD',12,0.001,1e5],
        n:['Open shots|Disparos abiertos','',150,1,1e5],lp:['Shot length|Longitud del disparo','in',12,0.1,100],
        rp:['Tunnel radius|Radio del túnel','in',0.18,0.01,3],rc:['Crushed radius|Radio compactado','in',0.35,0.01,10],
        kc:['Crushed k|k compactada','mD',3,0.001,1e5],kg:['Gravel k|k de grava','mD',120000,1,1e7],
        lg:['Packed length per shot|Longitud empacada por disparo','in',10,0,100]},
      ({pr,pw,mu,bo,rho,sg,z,temp,re,rw,rd,h,hp,k,kv,kd,n,lp,rp,rc,kc,kg,lg})=>{
        whole(n);
        check(pr>pw && re>rd && rd>=rw && hp<=h && rc>=rp && lg<=lp,'Check pressure ordering, radii and completion lengths.|Revise el orden de las presiones, radios y longitudes de terminación.');
        const T=gas?z*(temp+459.67):0, L=lp/12, r=rp/12, g=lg/12;
        const sd=Math.log(rd/rw)*(k/kd-1), sp=(h/hp-1)*(Math.log(h/rw*Math.sqrt(k/kv))-2);
        const sc=h/(L*n)*(k/kc-k/kd)*Math.log(rc/rp), sgp=2*g*h*k/(kg*n*r*r);
        const skin=[Math.log(re/rw)-0.75+sd,sp+sc,sgp];
        const a=skin.map(s=>(gas?1422*T:141.2*bo)*mu*s/(k*h));
        const beta=k=>2.33e10/k**1.2, factor=gas?3.161e-12*sg*T:2.3e-14*bo**2*rho;
        const b=[factor*beta(k)/(h*h*rw),factor*beta(kc)/(r*(L*n)**2),
          (gas?1.263e-11*sg*T:9.2e-14*bo**2*rho)*1.47e7/kg**0.55*g/(n*n*r**4)];
        check(a[0]>0 && a[0]+a[1]>0,'The linear resistance must be positive. Check skins.|La resistencia lineal debe ser positiva. Revise los daños.');
        const f=p=>gas?p*p:p, delta=f(pr)-f(pw);
        const solve=i=>{
          const A=sum(a.slice(0,i)), B=sum(b.slice(0,i));
          return 2*delta/(A+Math.sqrt(A*A+4*B*delta));
        };
        const q=solve(3);
        return {rows:[['Damage skin|Daño de formación','',sd],['Partial penetration skin|Daño por penetración parcial','',sp],
          ['Crushed-zone skin|Daño por compactación','',sc],['Gravel equivalent skin|Daño equivalente de grava','',sgp],
          ['Open hole rate|Caudal a agujero descubierto',rate,solve(1)],['Perforated rate|Caudal con disparos',rate,solve(2)],
          ['Packed rate|Caudal con grava',rate,q],['Non-Darcy loss share|Fracción de pérdida no darciana','%',100*sum(b)*q*q/delta]],
          plot:['Packed rate|Caudal con grava',rate,'Flowing pressure|Presión de flujo','psia',
            series(0,q,x=>{const p=f(pr)-sum(a)*x-sum(b)*x*x;return gas?Math.sqrt(p):p;})]};
      });
  }

  add(11,'2–5','sales-allocation','Sales allocation by well|Asignación de ventas por pozo',
    'Paste one well per row over a shared accounting period. Enter daily test rates and producing hours. Shrinkage applies only to oil. Subtract metered lift gas before reconciling volumes. Each phase balances independently.|Pegue un pozo por fila para el mismo período. Use caudales de prueba diarios y horas de producción. La contracción solo afecta al aceite. Reste el gas de bombeo medido antes de conciliar los volúmenes por fase.',
    'Oᵢ = qoᵢ tᵢ SFᵢ/24, Gᵢ = (qgᵢ−qinjᵢ)tᵢ/24, Wᵢ = qwᵢ tᵢ/24, Vᵢ* = Vᵢ Vmeter/ΣVᵢ',
    {days:['Period|Período','d',1,0.01,366],o:['Metered oil|Aceite medido','STB',830,0,1e10],
      w:['Metered water|Agua medida','bbl',442,0,1e10],g:['Net metered gas|Gas neto medido','Mscf',690,0,1e10],
      data:['Oil bbl/d, SF, hours, water bbl/d, gas Mscf/d, injection Mscf/d|Aceite bbl/d, SF, horas, agua bbl/d, gas Mscf/d, inyección Mscf/d',
        'text','500,0.8,24,120,330,50\n375,0.8,24,100,220,0\n500,0.8,12,200,280,50\n125,0.8,24,120,135,20']},
    ({days,o,w,g,data})=>{
      const source=table(data,6,1,50).map(([oil,f,h,water,gas,inj])=>{
        check(h<=days*24 && f>0 && f<=1 && inj<=gas,'Check runtime, shrinkage (0 < SF ≤ 1) and injected gas.|Revise horas, contracción (0 < SF ≤ 1) y gas inyectado.');
        return [oil*f*h/24,water*h/24,(gas-inj)*h/24];
      });
      const names=[['Oil','Aceite','STB'],['Water','Agua','bbl'],['Gas','Gas','Mscf']];
      const rows=[], result=source.map(()=>[]);
      [o,w,g].forEach((sales,j)=>{
        const total=sum(source.map(r=>r[j])), [en,es,u]=names[j];
        check(total>0 || sales===0,'Cannot allocate a measured phase with no test volume.|No se puede asignar una fase medida sin volumen de prueba.');
        const f=total?sales/total:null;
        rows.push([`${en} before allocation|${es} antes de asignar`,u,total],[`${en} factor|Factor de ${es.toLowerCase()}`,'',f]);
        for(let i=0;i<source.length;i++)result[i].push(source[i][j]*(f??0));
        rows.push([`${en} residual|Residuo de ${es.toLowerCase()}`,u,sales-sum(result.map(r=>r[j]))]);
      });
      result.forEach((r,i)=>r.forEach((v,j)=>{
        const [en,es,u]=names[j];
        rows.push([`Well ${i+1} · ${en}|Pozo ${i+1} · ${es}`,u,v]);
      }));
      return {rows,note:'Well numbers are row positions. Zero theoretical and measured totals have no defined factor. No records are posted.|Los números son posiciones de fila. Si ambos totales son cero, el factor no está definido. No se guardan registros.'};
    });

  add(11,'2–3, 30–32','meter-reconciliation','Uncertainty-weighted allocation|Asignación ponderada por incertidumbre',
    'Use independent stock-tank estimates and absolute standard uncertainties. Treat sales as exact. Larger uncertainties receive more adjustment. Reject a negative allocation.|Use estimaciones independientes a condiciones de tanque e incertidumbres estándar absolutas. Considere exacta la venta. Las estimaciones más inciertas reciben mayor ajuste. Se rechazan asignaciones negativas.',
    'r = Vmeter − ΣVᵢ, Vᵢ* = Vᵢ + r σᵢ²/Σσⱼ²',
    {vol:['Measured sales|Ventas medidas','STB',1280,0,1e10],data:['Estimate (STB), standard uncertainty (STB) per well|Estimación (STB), incertidumbre estándar (STB) por pozo','text','500,5\n430,15\n300,10']},
    ({vol,data})=>{
      const src=table(data,2,2,50), r=vol-sum(src.map(v=>v[0])), s2=sum(src.map(v=>v[1]**2));
      check(s2>0,'Specify a positive uncertainty on at least one well.|Indique una incertidumbre positiva en al menos un pozo.');
      const rows=[['Adjustment|Ajuste','STB',r],['Discrepancy in standard deviations|Discrepancia en desviaciones estándar','',r/Math.sqrt(s2)]];
      const allocated=src.map(([v,s],i)=>{
        const a=v+r*s*s/s2;
        check(a>=0,'Negative allocation. Revisit test and meter values.|Asignación negativa. Revise las pruebas y el medidor.');
        rows.push([`Well ${i+1} · allocated|Pozo ${i+1} · asignado`,'STB',a]);
        return a;
      });
      rows.push(['Balance residual|Residuo de balance','STB',vol-sum(allocated)]);
      return {rows};
    });

  add(11,'6–9, 19–20','phase-meter','Multiphase meter reconstruction|Reconstrucción de medición multifásica',
    'Enter in-situ holdup, cross-sectional oil fraction within liquid and separate phase velocities. Gas expansion assumes Zstd = 1 at 14.7 psia and 60 °F. Excludes flash gas.|Ingrese colgamiento in situ, fracción de área de aceite dentro del líquido y velocidades por fase. Gas estándar a 14.7 psia y 60 °F con Zstd = 1. Se excluye gas liberado adicional.',
    'Qᵢ = vᵢ A αᵢ, αo = HL fo, αw = HL(1−fo), αg = 1−HL, Qg,std = Qg P Tstd/(Pstd Z T)',
    {d:['Meter ID|Diámetro interior','in',3,0.1,100],hl:['Liquid holdup|Colgamiento de líquido','%',45,0,100],
      fo:['Oil share of liquid area|Área de aceite en el líquido','%',62,0,100],vo:['Oil velocity|Velocidad de aceite','ft/s',5,0,1e3],
      vw:['Water velocity|Velocidad de agua','ft/s',4,0,1e3],vg:['Gas velocity|Velocidad de gas','ft/s',15,0,1e3],
      p:['Meter pressure|Presión del medidor','psia',120,1,20000],temp,z:['Gas Z|Z del gas','',0.92,0.1,3],
      sf:['Oil shrinkage|Contracción del aceite','',0.89,0.01,1]},
    ({d,hl,fo,vo,vw,vg,p,temp,z,sf})=>{
      const a=Math.PI*(d/24)**2*86400, o=a*vo*hl*fo/1e4, w=a*vw*hl*(100-fo)/1e4, g=a*vg*(1-hl/100);
      return {rows:[['In-situ oil|Aceite in situ','bbl/d',o/ft3],['Stabilized oil|Aceite estabilizado','STB/d',o*sf/ft3],
        ['In-situ water|Agua in situ','bbl/d',w/ft3],['In-situ gas|Gas in situ','bbl/d',g/ft3],
        ['Standard free gas|Gas libre estándar','Mscf/d',g*p*standard/(14700*z*(temp+459.67))],
        ['In-situ water cut|Corte de agua in situ','%',w+o?100*w/(w+o):null],['Flowing GVF|Fracción volumétrica de gas en flujo','%',w+o+g?100*g/(w+o+g):null]]};
    });

  add(11,'10–17','cyclone-g','Cyclone inlet acceleration|Aceleración de entrada al ciclón',
    'Use actual liquid and gas volumes at inlet conditions. Ideal tangential inlet and fully occupied working volume. Acceleration alone cannot predict separation efficiency.|Use volúmenes reales de líquido y gas en la entrada. Entrada tangencial ideal y volumen útil ocupado. La aceleración no determina por sí sola la eficiencia.',
    'v = (Ql+Qg)/A, a/g = v²/(rg), t = V/(Ql+Qg)',
    {liquid,gas:['Actual gas flow|Caudal real de gas','bbl/d',4000,0,1e8],area:['Inlet area|Área de entrada','in²',4,0.01,1e3],
      dia:['Vessel diameter|Diámetro del recipiente','in',8,0.1,500],v:['Working volume|Volumen útil','ft³',2,0.001,1e5]},
    ({liquid,gas,area,dia,v})=>{
      const q=(liquid+gas)*ft3/86400;
      check(q>0,'Enter positive total flow.|Ingrese un caudal total positivo.');
      const speed=q*144/area, acc=x=>(q*144/x)**2/(dia/24*9.80665/foot);
      return {rows:[['Inlet velocity|Velocidad de entrada','ft/s',speed],['Acceleration|Aceleración','g',acc(area)],
        ['Residence time|Tiempo de residencia','s',v/q]],plot:['Inlet area|Área de entrada','in²','Acceleration|Aceleración','g',series(area/2,2*area,acc)]};
    });

  add(11,'28–32','coriolis-cut','Coriolis water cut and oil error|Corte de agua y error de aceite por Coriolis',
    'Use specific gravities at the same temperature in a gas-free, additive-volume liquid. Report the bias without clipping impossible results.|Use densidades relativas a la misma temperatura en un líquido sin gas con volúmenes aditivos. Se informa el sesgo sin recortar valores imposibles.',
    'fw = (SGmix−SGo)/(SGw−SGo), Δfw = ΔSG/(SGw−SGo), Qo = Ql(1−fw)',
    {o:['Oil SG|Densidad relativa del aceite','',0.8975,0.1,2],w:['Water SG|Densidad relativa del agua','',1.0134,0.5,2],
      m:['Blend SG|Densidad relativa de mezcla','',0.9844,0.1,2],bias:['Density bias|Sesgo de densidad','',0.001,-0.1,0.1],liquid},
    ({o,w,m,bias,liquid})=>{
      const cut=x=>(x-o)/(w-o), f=cut(m), delta=bias/(w-o);
      check(Math.abs(w-o)>1e-6 && f>=0 && f<=1,'Mixture SG must lie between distinct phase values.|La densidad relativa de mezcla debe estar entre valores de fase distintos.');
      return {rows:[['Water cut|Corte de agua','%',100*f],['Apparent water cut|Corte aparente','%',100*(f+delta)],
        ['Water cut change|Cambio del corte de agua','pp',100*delta],['Net oil|Aceite neto','bbl/d',liquid*(1-f)],
        ['Oil bias|Sesgo de aceite','bbl/d',-liquid*delta],['Relative oil bias|Sesgo relativo de aceite','%',liquid&&f<1?-100*delta/(1-f):null]],
        plot:['Mixture SG|Densidad relativa de mezcla','','Water cut|Corte de agua','%',series(Math.min(o,w),Math.max(o,w),x=>100*cut(x))]};
    });

  add(11,'21–26, 33–37','meter-comparison','Meter commissioning comparison|Comparación de medidores',
    'Paste synchronized reference and meter readings for a single quantity in the same units. Require positive reference readings. All errors are relative to the reference.|Pegue pares sincronizados de referencia y medidor para una sola variable con las mismas unidades. Se requieren referencias positivas. Los errores son relativos a la referencia.',
    'eᵢ = 100(Mᵢ−Rᵢ)/Rᵢ, MAPE = mean(abs(e)), RMS = √mean(e²)',
    {data:['Reference, meter per test|Referencia, medidor por prueba','text','112,114\n124,123\n108,112\n130,131\n125,122'],
      limit:['Absolute error threshold|Umbral de error absoluto','%',3,0,1e3]},
    ({data,limit})=>{
      const errors=table(data,2,2).map(([r,m])=>{check(r>0,'Use a positive reference.|Use una referencia positiva.');return 100*(m-r)/r;});
      return {rows:[['Mean bias|Sesgo medio','%',sum(errors)/errors.length],['MAPE|Error absoluto porcentual medio','%',sum(errors.map(Math.abs))/errors.length],
        ['RMS|Error cuadrático medio (raíz)','%',Math.sqrt(sum(errors.map(x=>x*x))/errors.length)],
        ['Tests beyond threshold|Pruebas fuera del umbral','',errors.filter(x=>Math.abs(x)>limit).length]],
        plot:['Test|Prueba','','Error|Error','%',errors.map((x,i)=>[i+1,x])]};
    });

  add(12,'1–6, 21, 44–45','boost-point','Surface pump operating point|Punto de operación de bomba superficial',
    'Paste measured or simulated curves at a fixed gas fraction, speed and pressure datum. Interpolate linearly and report all bracketed duty points. No extrapolation or stability test.|Pegue curvas medidas o simuladas con fracción de gas, velocidad y referencia de presión fijas. Interpole linealmente todos los puntos de operación acotados. Sin extrapolación ni prueba de estabilidad.',
    'M(q) = Pwell(q) + ΔPpump(q) − Pline(q), M(q*) = 0',
    {curves:['Rate bbl/d, available psia, required psia, pump rise psi|Caudal bbl/d, disponible psia, requerida psia, diferencial de bomba psi','text',
      '0,300,105,220\n1000,270,135,210\n2000,230,190,190\n3000,190,260,165\n4000,135,350,125\n5000,70,460,80']},
    ({curves})=>{
      const src=table(curves,4,2);
      check(src.every(([x,p,w],i)=>p>0 && w>0 && (!i||x>src[i-1][0])),'Use increasing rates and positive absolute pressures.|Use caudales crecientes y presiones absolutas positivas.');
      const margin=src.map(([x,p,w,dp])=>[x,p+dp-w]);
      function roots(points){
        const out=[];
        points.forEach(([x,y],i)=>{
          if(!y)out.push(x);
          if(!i)return;
          const [prev,last]=points[i-1];
          check(y||last,'Overlapping curves leave a nonunique interval.|Las curvas superpuestas dejan un intervalo sin solución única.');
          if(y*last<0)out.push(prev+(x-prev)*last/(last-y));
        });
        return out;
      }
      const natural=roots(src.map(([x,p,w])=>[x,p-w])), boosted=roots(margin);
      return {rows:[['Unboosted intersections|Intersecciones sin bomba','',natural.length],
        ...natural.map((q,i)=>[`Natural rate ${i+1}|Caudal natural ${i+1}`,'bbl/d',q]),
        ['Boosted intersections|Intersecciones con bomba','',boosted.length],
        ...boosted.map((q,i)=>[`Boosted rate ${i+1}|Caudal con bomba ${i+1}`,'bbl/d',q]),
        ['Increment at unique roots|Incremento con raíces únicas','bbl/d',boosted.length===1&&natural.length===1?boosted[0]-natural[0]:null]],
        plot:['Rate|Caudal','bbl/d','Boosted pressure margin|Margen de presión con bomba','psi',margin]};
    });

  add(12,'11–12, 30–32, 41–47','gas-compression','Gas compression and heat balance|Compresión de gas y balance térmico',
    'Dry ideal gas with constant specific heats. Use absolute pressures. Compare polytropic temperature to an independent adiabatic compressor at the specified isentropic efficiency. Heat rejection follows the adiabatic stage.|Gas ideal seco con calores específicos constantes. Use presiones absolutas. Compare la temperatura politrópica con una etapa adiabática independiente a la eficiencia isentrópica indicada. El enfriamiento ocurre después de la etapa.',
    'T₂s = T₁ r^((k−1)/k), T₂n = T₁ r^((n−1)/n), W = ṁ cp(T₂s−T₁)/η, Tcool = T₂−Q̇loss/(ṁcp)',
    {pIn,pOut,temp,k:['Heat capacity ratio|Relación de calores específicos','',1.3,1.01,1.7],n:['Polytropic exponent|Exponente politrópico','',1.17,1,2],
      eff:['Isentropic efficiency|Eficiencia isentrópica','%',76,1,100],sg:['Gas specific gravity|Densidad relativa del gas','',0.72,0.1,3],
      q:['Standard gas rate|Caudal estándar de gas','Mscf/d',800,0.001,1e7],loss:['Aftercooler duty|Carga del posenfriador','Btu/h',40000,0,1e10]},
    ({pIn,pOut,temp,k,n,eff,sg,q,loss})=>{
      higher(pOut,pIn);
      const T=temp+459.67, r=pOut/pIn, iso=T*r**((k-1)/k), poly=T*r**((n-1)/n);
      const mdot=q*1000/24*14.7*28.97*sg/(10.7316*standard), cp=10.7316*144/778.169/(28.97*sg)*k/(k-1);
      const t=T+(iso-T)*100/eff, cool=t-loss/(mdot*cp);
      check(cool>0,'Cooling duty implies a nonpositive absolute temperature.|La carga de enfriamiento implica temperatura absoluta no positiva.');
      return {rows:[['Pressure ratio|Relación de presiones','',r],['Mass rate|Caudal másico','lb/min',mdot/60],
        ['Isothermal discharge|Descarga isotérmica','°F',temp],['Polytropic discharge|Descarga politrópica','°F',poly-459.67],
        ['Isentropic discharge|Descarga isentrópica','°F',iso-459.67],['Adiabatic discharge|Descarga adiabática','°F',t-459.67],
        ['Gas power input|Potencia suministrada al gas','hp',mdot*cp*(t-T)*778.169/(3600*550)],
        ['Aftercooler outlet|Salida del posenfriador','°F',cool-459.67]],
        plot:['Pressure ratio|Relación de presiones','','Polytropic temperature|Temperatura politrópica','°F',series(1,r,x=>T*x**((n-1)/n)-459.67)]};
    });

  add(12,'13–26, 35–37','pd-balance','Pump slip and line storage|Deslizamiento y almacenamiento en línea',
    'Single slightly compressible liquid. Infer slip from a test at the same speed and differential. Compute only an instantaneous pressure derivative for a fixed-volume line. Excludes gas and transients.|Líquido monofásico ligeramente compresible. Estime deslizamiento con una prueba a igual velocidad y diferencial. Solo se calcula la derivada instantánea de presión en una línea de volumen fijo. Se excluyen gas y transitorios.',
    'Qth = Vrev N, Qslip = Qth − Qtest, dP/dt = (Qtest − Qbypass − Qout)/(V c)',
    {vol:['Displacement per revolution|Desplazamiento por vuelta','in³/rev',48,0.01,1e6],rpm:['Speed|Velocidad','rpm',1200,1,30000],
      test:['Gross pump delivery|Descarga bruta','gpm',215,0,1e6],recycle:['External recycle|Recirculación externa','gpm',20,0,1e6],
      out:['Line outflow|Salida de la línea','gpm',194,0,1e6],v:['Line volume|Volumen de la línea','bbl',300,1,1e7],
      c:['Effective compressibility|Compresibilidad efectiva','1/psi',0.000005,1e-9,0.01],dp:['Differential|Diferencial','psi',250,0,50000],eff},
    ({vol,rpm,test,recycle,out,v,c,dp,eff})=>{
      const q=vol*rpm/231, net=test-recycle;
      check(q>=test && net>=0,'Check displacement, test and recycle at the same conditions.|Revise desplazamiento, prueba y recirculación a las mismas condiciones.');
      return {rows:[['Theoretical flow|Caudal teórico','gpm',q],['Internal slip|Deslizamiento interno','gpm',q-test],
        ['Volumetric efficiency|Eficiencia volumétrica','%',100*test/q],['Net line inflow|Entrada neta a la línea','gpm',net],
        ['Pressure derivative|Derivada de presión','psi/s',(net-out)/(42*60*v*c)],
        ['Gross shaft power|Potencia bruta al eje','hp',power(test*1440/42,dp)*100/eff],
        ['Bypass hydraulic power|Potencia hidráulica de recirculación','hp',power(recycle*1440/42,dp)]]};
    });

  add(13,'2–13, 17–24','parallel-boost','Multiphase boosting in parallel|Bombeo multifásico en paralelo',
    'Split equal suction volumes among identical pumps. Liquid is incompressible. Free gas follows reversible isothermal compression at constant Z. Compare duty with entered test limits. No phase change, seal model or automatic control.|Reparta el volumen de succión entre bombas idénticas. Líquido incompresible y gas libre en compresión isotérmica reversible con Z constante. Compare con límites de prueba. Sin cambio de fase, modelo de sello ni control automático.',
    'Qg,s = Qstd Z Ps,std Ts/(Ps Tstd), GVF = Qg,s/Qtotal, W = (Ql ΔP + Ps Qg,s ln(Pd/Ps))/η',
    {liquid,gas:['Standard free gas|Gas libre estándar','Mscf/d',700,0,1e7],pIn,pOut,temp,z:['Suction Z|Z de succión','',0.93,0.1,3],eff,
      n:['Parallel units|Unidades en paralelo','',2,1,100],cap:['Tested suction capacity per unit|Capacidad probada de succión por unidad','bbl/d',17000,1,1e8],
      kw:['Rated shaft power per unit|Potencia nominal al eje por unidad','hp',200,1,1e6]},
    ({liquid,gas,pIn,pOut,temp,z,eff,n,cap,kw})=>{
      whole(n); higher(pOut,pIn);
      const g=gas*1000/ft3*z*14.7/pIn*(temp+459.67)/standard, q=g+liquid;
      check(q>0,'Specify a positive total suction rate.|Indique un caudal de succión positivo.');
      const h=p=>100/eff*(power(liquid,p-pIn)+power(g,pIn*Math.log(p/pIn)));
      return {rows:[['Suction gas|Gas de succión','bbl/d',g],['Suction GVF|Fracción de gas en succión','%',100*g/q],
        ['Suction per unit|Succión por unidad','bbl/d',q/n],['Total discharge|Descarga total','bbl/d',liquid+g*pIn/pOut],
        ['Total shaft power|Potencia total al eje','hp',h(pOut)],['Rate margin per unit|Margen de caudal por unidad','bbl/d',cap-q/n],
        ['Power margin per unit|Margen de potencia por unidad','hp',kw-h(pOut)/n]],
        note:'Negative margins indicate exceeded inputs. High gas fractions need a separate thermal model and vendor maps.|Los márgenes negativos superan los límites ingresados. Una fracción de gas elevada requiere modelo térmico y curvas del fabricante.',
        plot:['Discharge pressure|Presión de descarga','psia','Power|Potencia','hp',series(pIn,pOut,h)]};
    });

  add(13,'12–18, 25–27','boost-field','Booster reliability and incremental production|Confiabilidad y producción incremental',
    'Compare historical uptime, recorded repair causes and incremental oil during operation. Use a constant netback before fixed costs. Undiscounted screening excludes taxes, production decline and other revenue.|Compare disponibilidad histórica, causas de reparación y aceite incremental en operación. Use un margen unitario constante antes de costos fijos. Cálculo sin descuento, impuestos, declinación ni otros ingresos.',
    'U = (D−Doff)/D, MTBR = U D/N, ΔV = U Δq t, cash = ΔV m − C t',
    {days:['Observation window|Ventana de observación','d',730,1,1e5],off:['Downtime|Inactividad','d',22,0,1e5],
      wear:['Wear repairs|Reparaciones por desgaste','',4,0,1e6],seal:['Seal repairs|Reparaciones de sello','',2,0,1e6],
      other:['Other repairs|Otras reparaciones','',1,0,1e6],q:['Incremental oil while online|Aceite incremental en operación','STB/d',245,-1e6,1e6],
      margin:['Netback|Margen por barril','USD/STB',28,-1e3,1e3],cost:['Daily fixed cost|Costo fijo diario','USD/d',730,0,1e9],
      cap:['Installed cost|Costo instalado','USD',810000,0,1e12]},
    ({days,off,wear,seal,other,q,margin,cost,cap})=>{
      whole(wear,seal,other);
      check(days>=off,'Downtime exceeds the observation period.|La inactividad supera el período de observación.');
      const n=wear+seal+other,u=1-off/days,daily=q*u*margin-cost;
      return {rows:[['Availability|Disponibilidad','%',100*u],['Operating days per repair|Días operativos por reparación','d',n?(days-off)/n:null],
        ['Wear share|Proporción por desgaste','%',n?100*wear/n:null],['Seal share|Proporción por sello','%',n?100*seal/n:null],
        ['30-day incremental oil|Aceite incremental en 30 días','STB',q*u*30],['30-day cash contribution|Contribución en 30 días','USD',daily*30],
        ['Simple payback|Recuperación simple','d',daily>0?cap/daily:null]],
        plot:['Elapsed time|Tiempo transcurrido','d','Cumulative net cash|Flujo neto acumulado','USD',series(0,365,x=>daily*x-cap)]};
    });

  if (typeof module !== 'undefined') module.exports=items;
  else (window.OilCourse ||= []).push(...items);
})();
