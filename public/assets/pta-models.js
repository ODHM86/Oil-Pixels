'use strict';
// Linear, slightly compressible, single-phase kernels. prepare(id,p)(hours)
// gives positive pressure drop in psi for a step from 0 to 1 stock-tank bbl/d.
// Time superposition and history matching belong to the caller. The formulas,
// normalizations, limitations and independent checks are in docs/pta-models.md.
const PTAModels = (() => {
  const {PI,exp,log,sqrt,abs,tanh,cos,sin,max,min}=Math;
  const fields={
    rw:['Well radius|Radio del pozo','ft',.3,.005,10],
    skin:['Positive skin|Daño positivo','',2,0,50],
    C:['Storage C|Almacenamiento C','bbl/psi',.02,1e-7,1e3],
    dx:['First distance or radius|Primera distancia o radio','ft',250,1,1e6],
    dy:['Second distance or width|Segunda distancia o ancho','ft',500,1,1e6],
    L:['Fracture half-length|Semilongitud de fractura','ft',150,1,1e5],
    fc:['Conductivity FCD|Conductividad FCD','',PI,.05,1e5],
    omega:['Fracture storativity ω|Almacenamiento de fracturas ω','fraction',.05,.0001,.9999],
    lambda:['Transfer λ|Transferencia λ','',1e-5,1e-14,10],
    kr:['Vertical / horizontal k|k vertical / horizontal','',.1,1e-5,10],
    length:['Total lateral length|Longitud lateral total','ft',800,1,1e5],
    mobility:['Mobility ratio 2/1|Movilidad relativa 2/1','',.4,.001,1e3],
    diffusivity:['Diffusivity ratio 2/1|Difusividad relativa 2/1','',.7,.001,1e3],
    beta:['Leakage rate β|Tasa de fuga β','1/h',.001,1e-9,100],
    fraction:['First layer h fraction|Fracción de h en primera capa','fraction',.4,.01,.99],
    ratio:['Transfer ratio λ₂/λ₁|Razón de transferencia λ₂/λ₁','',.01,.00001,.95],
    stages:['Fracture count|Número de fracturas','',5,2,50],
    penetration:['Open height fraction|Fracción abierta del espesor','fraction',.3,.005,.999]
  };
  const catalog=[];
  let group='Vertical wells|Pozos verticales';
  const add=(id,name,params,fit,equation,note)=>{
    catalog.push({id,name,group,params:params.split(' '),fit:('k '+fit).trim().split(' '),equation,note});
  };
  add('radial','Infinite radial · finite radius|Radial infinito · radio finito','rw','',
    'Z = K₀(x) / [x K₁(x)]','Fully penetrating, no skin or storage.|Penetración total, sin daño ni almacenamiento.');
  add('linesource','Infinite radial · line source|Radial infinito · fuente lineal','rw','',
    'pD = ½ E₁(rw² / 4αt)','Late-time approximation at well radius. Check αt/rw² ≫ 1.|Aproximación a tiempo tardío. Verifique αt/rw² ≫ 1.');
  add('skin','Radial with skin|Radial con daño','rw skin','skin',
    'Zs = Z + S','Instantaneous pressure loss for nonnegative skin.|Caída de presión instantánea para daño no negativo.');
  add('storage','Wellbore storage and skin|Almacenamiento de pozo y daño','rw skin C','skin C',
    'Zc = (Z + S) / [1 + s C* (Z + S)]','Constant storage C in reservoir bbl per psi. Early pressure follows elapsed time.|C constante en barriles de yacimiento por psi. Presión temprana proporcional al tiempo.');
  add('composite','Two-zone radial composite|Radial compuesto de dos zonas','rw dx mobility diffusivity','dx mobility',
    'p₁(R) = p₂(R), M₁ ∂p₁/∂r = M₂ ∂p₂/∂r','Sharp concentric interface at R = first distance. Hold the diffusivity ratio fixed.|Interfaz concéntrica en la primera distancia. Razón de difusividad fija.');
  add('leaky','Distributed pressure support|Soporte distribuido de presión','rw beta','beta',
    'x = rw √[(s + β) / α]','Uniform leakage to a constant-pressure source. No storage in the seal.|Fuga uniforme a una fuente de presión constante. Sello sin almacenamiento.');
  add('commingled','Two commingled layers|Dos capas con producción conjunta','rw mobility diffusivity fraction','mobility',
    '1/Z = f/Z₁ + (1 − f) M₂/(M₁ Z₂)','Equal well pressure. Layers communicate only through the well. k is layer 1 permeability.|Presión de pozo común. Las capas se comunican solo por el pozo. k corresponde a la capa 1.');
  group='Naturally fractured|Naturalmente fracturados';
  const wrNote='Finite well radius. λ referenced to rw.|Radio de pozo finito. λ basada en rw.';
  add('wr','Warren–Root · pseudo-steady transfer|Warren–Root · transferencia pseudoestacionaria','rw omega lambda','omega lambda',
    'F = ω + (1 − ω)/(1 + u)',wrNote);
  add('slab','Transient slab matrix|Matriz de láminas transitoria','rw omega lambda','omega lambda',
    'F = ω + (1 − ω) tanh(z)/z, z = √(3u)',wrNote);
  add('sphere','Transient spherical blocks|Bloques esféricos transitorios','rw omega lambda','omega lambda',
    'F = ω + (1 − ω) 3(z coth z − 1)/z², z = √(15u)',wrNote);
  add('triple','Triple porosity · two matrix populations|Triple porosidad · dos poblaciones de matriz','rw omega lambda ratio','omega lambda',
    'F = ω + (1 − ω) [1/(1 + u₁) + 1/(1 + u₂)] / 2','Two independent matrix continua, equal matrix storage, transfer to fractures only.|Dos medios con igual almacenamiento de matriz. Solo intercambian con las fracturas.');
  add('wr_storage','Warren–Root with storage and skin|Warren–Root con almacenamiento y daño','rw omega lambda skin C','omega lambda',
    'Zc = (ZWR + S) / [1 + s C* (ZWR + S)]','Set skin and storage from early-time evidence before fitting transfer.|Defina daño y almacenamiento a partir de datos tempranos antes del ajuste.');
  add('slab_storage','Slab transfer with storage and skin|Láminas con almacenamiento y daño','rw omega lambda skin C','omega lambda',
    'Zc = (Zslab + S) / [1 + s C* (Zslab + S)]','Transient matrix diffusion. Storage can obscure early exchange.|Difusión transitoria en matriz. El almacenamiento puede ocultar el intercambio temprano.');
  add('wr_fault','Warren–Root with sealing fault|Warren–Root con falla sellante','rw omega lambda dx','lambda dx',
    'Z = ZWR + K₀(2d √(s F/α))','Single image at twice the first distance. Hold ω fixed.|Una imagen al doble de la primera distancia. ω fija.');
  add('wr_closed','Warren–Root · closed circle|Warren–Root · círculo cerrado','rw omega lambda dx','lambda dx',
    '∂pWR/∂r = 0 at R','Centered well. First distance is drainage radius. Hold ω fixed.|Pozo centrado. Primera distancia igual al radio de drenaje. ω fija.');
  group='Reservoir boundaries|Fronteras del yacimiento';
  const corner='Distances to two perpendicular planes. Line-source images.|Distancias a dos planos perpendiculares. Imágenes de fuente lineal.';
  add('fault','Single sealing fault|Falla sellante','rw dx','dx',
    'pD = P(rw) + P(2d)','One no-flow plane at first distance d.|Un plano sin flujo a la primera distancia d.');
  add('support','Single constant-pressure edge|Borde de presión constante','rw dx','dx',
    'pD = P(rw) − P(2d)','One supported plane at first distance d.|Un plano con soporte a la primera distancia d.');
  add('corner','Right angle · two faults|Ángulo recto · dos fallas','rw dx dy','dx dy',
    'pD = P(rw) + Px + Py + Pxy',corner);
  add('mixed_corner','Right angle · fault and support|Ángulo recto · falla y soporte','rw dx dy','dx dy',
    'pD = P(rw) + Px − Py − Pxy','First boundary sealed. Second at constant pressure.|Primera frontera sellada y segunda a presión constante.');
  add('open_corner','Right angle · two supported edges|Ángulo recto · dos bordes con soporte','rw dx dy','dx dy',
    'pD = P(rw) − Px − Py + Pxy',corner);
  add('wedge60','60° sealed wedge|Cuña sellada de 60°','rw dx','dx',
    'pD = P(rw) + 2P(2d) + 2P(2√3 d) + P(4d)','Bisector well. First distance is perpendicular to each plane.|Pozo en la bisectriz. Primera distancia perpendicular a ambos planos.');
  add('channel','Sealed channel|Canal cerrado','rw dx','dx',
    'dpD/d ln t = g₀ Θ₊(d)','Centered between sealing planes. First distance is half-width.|Pozo centrado entre dos planos sellados. Primera distancia igual al semiancho.');
  add('mixed_channel','Channel · fault and support|Canal · falla y soporte','rw dx dy','dx dy',
    'dpD/d ln t = g₀ Θ±(dx,dy)','First distance to a sealing wall and second to the parallel supported wall.|Primera distancia a pared sellada y segunda a pared paralela con soporte.');
  add('open_channel','Supported channel|Canal con soporte','rw dx','dx',
    'dpD/d ln t = g₀ Θ₋(d)','Centered between supported planes. First distance is half-width.|Pozo centrado entre planos a presión constante. Primera distancia igual al semiancho.');
  const box='Centered well. Enter distances to each pair of opposite sides.|Pozo centrado. Indique distancias a cada par de lados opuestos.';
  add('box','Closed rectangle|Rectángulo cerrado','rw dx dy','dx dy',
    'dpD/d ln t = g₀ Θ₊(dx) Θ₊(dy)',box);
  add('box_open','Supported rectangle|Rectángulo con soporte','rw dx dy','dx dy',
    'dpD/d ln t = g₀ Θ₋(dx) Θ₋(dy)',box);
  add('circle','Closed circle|Círculo cerrado','rw dx','dx',
    '∂p/∂r = 0 at R','Centered well. First distance is the sealing radius.|Pozo centrado. La primera distancia es el radio sellado.');
  add('circle_open','Supported circle|Círculo con soporte','rw dx','dx',
    'p(R) = pi','Centered well. Fixed pressure at the specified outer radius.|Pozo centrado. Presión fija en el radio exterior indicado.');
  group='Hydraulic fractures|Fracturas hidráulicas';
  add('hf','Cinco-Ley & Samaniego · finite conductivity|Cinco-Ley y Samaniego · conductividad finita','L fc','L fc',
    'FCD = kf wf / (k xf)','Two symmetric wings. L is the half-length xf.|Dos alas simétricas. L es la semilongitud xf.');
  add('combined','Finite fracture in Warren–Root medium|Fractura finita en medio Warren–Root','L fc omega lambda','L fc',
    'αt/xf², x = xf √(s F/α)','Set ω and λ before fitting. λ uses xf instead of rw.|Defina ω y λ antes del ajuste. λ basada en xf en lugar de rw.');
  add('ifrac','Infinite-conductivity fracture|Fractura de conductividad infinita','L','L',
    'FCD → ∞, p(x) = pw','Equal pressure along two symmetric wings.|Presión uniforme a lo largo de dos alas simétricas.');
  add('ufrac','Uniform-flux fracture|Fractura de flujo uniforme','L','L',
    'pD = ½ [E₁(a) + √(π/a) erf(√a)]','Pressure at center, equal flux along fracture. a = L²/(4αt).|Presión al centro y flujo uniforme en la fractura. a = L²/(4αt).');
  add('multihf','Multiple transverse fractures|Fracturas transversales múltiples','L stages length','L length',
    'pD = Σᵢ Σⱼ pD,ij / N²','Mean center pressure. Equal rates and spacing along the lateral. Integer N.|Presión media en centros. Caudales y espaciamiento uniformes. N entero.');
  group='Completion geometry|Geometría de terminación';
  const lateral='Uniform inflow, mid-depth lateral. Pressure at midpoint, offset rw in plan.|Flujo uniforme, lateral a media profundidad. Presión al centro, desplazada rw en planta.';
  add('horizontal','Horizontal well · sealed top and base|Pozo horizontal · techo y base sellados','rw kr length','length kr',
    'dpD/d ln t = g₀ U(length/2) V₊(h,kv/kh)',lateral);
  add('horizontal_open','Horizontal well · supported top and base|Pozo horizontal · techo y base con soporte','rw kr length','length kr',
    'dpD/d ln t = g₀ U(length/2) V₋(h,kv/kh)',lateral);
  add('partial','Partial penetration|Penetración parcial','rw kr penetration','penetration kr',
    'dpD/d ln t = g₀ Vpartial','Centered open interval with uniform influx. Sealed top and base.|Intervalo abierto centrado con entrada uniforme. Techo y base sellados.');
  add('limited_line','Finite linear reservoir|Yacimiento lineal finito','dx dy','dx',
    'Z = 2π coth(m dx) / (m dy)','Uniform flux across width dy, sealed end a distance dx away.|Flujo uniforme sobre el ancho dy, extremo sellado a distancia dx.');
  add('spherical','Spherical sink|Sumidero esférico','rw','',
    'Z = h / [2rw (1 + x)]','Infinite 3D exterior. Use before confinement effects.|Exterior 3D infinito. Usar antes de observar confinamiento.');

  const byId=new Map(catalog.map(m=>[m.id,m]));
  function defaults(id) {
    const m=byId.get(id);
    if(!m)throw Error('domain');
    const p=Object.fromEntries(m.params.map(k=>[k,fields[k][2]]));
    if(id==='combined')p.lambda=.1;
    return p;
  }

  // E₁(x) = ∫ₓ^∞ exp(-v)/v dv. Use the logarithmic expansion near zero
  // and the convergent continued fraction for the upper incomplete gamma.
  const gamma=.5772156649015329, rootPi=sqrt(PI);
  function e1(x) {
    if(x>730)return 0;
    if(x<=1){
      let t=1,r=-gamma-log(x);
      for(let n=1;n<=20;n++){ t*=-x/n; r-=t/n; if(abs(t)<1e-17)break; }
      return r;
    }
    let b=x+1,c=1e100,d=1/b,p=d;
    for(let n=1;n<=100;n++){
      b+=2;
      d=1/(b-n*n*d); c=b-n*n/c;
      const a=c*d;
      p*=a;
      if(abs(a-1)<1e-14)break;
    }
    return p*exp(-x);
  }
  // Squared positive abscissas and weights of 52-point Gauss-Hermite
  // quadrature for ∫ exp(-z²) f(z) dz. Negligible tails below 1e−18 omitted.
  const hermite=[
    .02349974545174817,.29949402485158516, .21162409772850765,.24835688537420772,
    .5885496556564083,.1706718293444073, 1.1556436128826395,.09706405557285881,
    1.9149911321201443,.045590184103438715, 2.8694384848332137,.01763516696573333,
    4.022653911405096,.005597702267934144, 5.379209465144427,.0014514479978625773,
    6.944688490705931,.00030574624681118956, 8.725825284829723,5.197599808292596e-5,
    10.730686164960115,7.074100498758209e-6, 12.968905056512702,7.635568040303828e-7,
    15.451992498719473,6.462305217288583e-8, 18.19374583298203,4.23066857742845e-9,
    21.210802311794055,2.1076390184671435e-10, 24.523399621789366,7.832644757121274e-12,
    28.15644675773867,2.1189539626185874e-13, 32.14107595384176,4.047376824044685e-15,
    36.5169719837051,5.2503117409059593e-17
  ];
  // K₀ and x K₁. For large x substitute cosh v = 1 + z²/x into
  // Kν(x) = ∫ exp(-x cosh v) cosh(νv) dv. Remove exp(-x) in ratios.
  function pair(x,scaled=false) {
    if(x<=3.5){
      const a=log(2/x)-gamma,b=x*x/4;
      let h=0,t=1,K=a,R=1;
      for(let j=1;j<36;j++){
        h+=1/j;t*=b/(j*j);
        K+=t*(a+h);R+=t*(1-2*j*(a+h));
        if(t<1e-18)break;
      }
      const f=scaled?exp(x):1;
      return [K*f,R*f];
    }
    let K=0,R=0;
    for(let i=0;i<hermite.length;i+=2){
      const s=hermite[i],a=hermite[i+1]/sqrt(1+.5*s/x);
      K+=a; R+=a*(x+s);
    }
    const f=sqrt(2/x)*(scaled?1:exp(-x));
    return [K*f,R*f];
  }
  function iPair(x){
    let I=1,R=0,t=1;
    for(let j=1;j<76;j++){
      t*=.25*x*x/(j*j);
      I+=t; R+=2*j*t;
      if(t<1e-17*I)break;
    }
    return [I,R];
  }
  // 12-term Gaver-Stehfest coefficients divided by the sample index.
  // Multiplying these by Z at s=i ln(2)/t directly inverts Z(s)/s.
  const factorial=n=>n<=1?1:n*factorial(n-1);
  const weights=Array.from({length:12},(_,j)=>{
    const i=j+1;
    let v=0;
    for(let k=Math.ceil(i/2);k<=min(i,6);++k)
      v+=k**6*factorial(2*k)/(factorial(6-k)*factorial(k)*factorial(k-1)*factorial(i-k)*factorial(2*k-i));
    return (i%2?-1:1)*v/i;
  });
  function invert(Z,t){
    const s=Math.LN2/t;
    let v=0;
    for(let i=0;i<12;i++)v+=weights[i]*Z(s*(i+1));
    return v;
  }
  function infinite(x){
    const [K,R]=pair(x,true);
    return K/R;
  }
  // Continuity of pressure and mobility-weighted normal gradient determines
  // the coefficient A of I₀. The outer medium is infinite in composite mode.
  function circular(id,x,y,p){
    if(y>25)return infinite(x);
    const [K,R]=pair(x),[I,J]=iPair(x);
    const [U,V]=pair(y),[W,T]=iPair(y);
    let A;
    if(id==='circle_open')A=-U/W;
    else if(id==='composite'){
      const D=p.mobility/infinite(y/sqrt(p.diffusivity));
      A=(V-D*U)/(T+D*W);
    } else A=V/T;
    return (K+A*I)/(R-A*J);
  }
  function transfer(id,p,v){
    const u=(1-p.omega)*v/p.lambda;
    let a;
    if(id==='slab'||id==='slab_storage'){
      const z=sqrt(3*u);
      a=tanh(z)/z;
    } else if(id==='sphere'){
      const z=sqrt(15*u);
      a=u<1e-6?1-u+10*u*u/7:3*(z/tanh(z)-1)/(z*z);
    } else if(id==='triple'){
      a=.5/(1+u*.5)+.5/(1+u*.5/p.ratio);
    } else a=1/(1+u);
    return p.omega+(1-p.omega)*a;
  }
  function radial(id,p,alpha,amp){
    const {rw,dx,dy,skin,C,omega}=p;
    const Z=s=>{
      if(id==='limited_line'){
        const m=sqrt(s/alpha);
        return 2*PI/(dy*m*tanh(m*dx));
      }
      const factor=omega===undefined?1:transfer(id,p,s*rw*rw/alpha);
      const m=sqrt(((id==='leaky'?p.beta:0)+s*factor)/alpha),x=rw*m;
      if(id==='spherical')return p.h/(2*rw*(1+x));
      if(id==='circle'||id==='circle_open'||id==='wr_closed'||id==='composite')
        return circular(id,x,dx*m,p);
      const z=infinite(x);
      if(id==='commingled')
        return 1/(p.fraction/z+(1-p.fraction)*p.mobility/infinite(x/sqrt(p.diffusivity)));
      if(id==='wr_fault')return z+pair(2*dx*m)[0];
      if(C)return (z+skin)/(1+24*s*C*amp/p.B*(z+skin));
      return z+(skin||0);
    };
    return t=>invert(Z,t);
  }
  function images(id,p,alpha){
    const {rw,dx,dy}=p;
    const terms=[[rw,1]];
    if(id==='wedge60')terms.push([2*dx,2],[2*sqrt(3)*dx,2],[4*dx,1]);
    else if(id!=='linesource'){
      const a=id==='support'||id==='open_corner'?-1:1;
      terms.push([2*dx,a]);
      if(dy){
        const b=id==='corner'?1:-1;
        terms.push([2*dy,b],[2*Math.hypot(dx,dy),a*b]);
      }
    }
    return t=>{
      const u=4*alpha*t;
      let sum=0;
      for(const [r,sign] of terms)sum+=sign*e1(r*r/u);
      return sum/2;
    };
  }
  // erf(x) for x≥0, evaluated from the positive series after multiplying
  // by exp(-x²). The upper tail at x=6 is below double precision.
  function erf(x) {
    if(x>=6)return 1;
    const a=x*x;
    let r=x,t=x;
    for(let n=1;n<=110;n++){
      t*=2*a/(2*n+1);r+=t;
      if(t<=1e-16*r)break;
    }
    return 2*r*exp(-a)/rootPi;
  }
  function U(L,u){
    const z=L/(2*sqrt(u));
    return .5*rootPi*erf(z)/z;
  }
  function uniform(L,u){
    return .5*e1(.25*L*L/u)+U(L,u);
  }
  // The same theta sum is evaluated with images at small times and
  // Fourier modes later. x = αt/d² for a centered channel of width 2d.
  function theta(x,open){
    if(x<.32){
      let v=1;
      for(let n=1;n<=4;n++)v+=((open&&n%2)?-2:2)*exp(-n*n/x);
      return v;
    }
    let v=open?0:1;
    for(let n=open ? .5 : 1;n<=4;n++)v+=2*exp(-PI*PI*n*n*x);
    return sqrt(PI*x)*v;
  }
  function mixed(u,a,b){
    const x=u/((a+b)**2),f=a/(a+b);
    if(x<.3){
      let v=0;
      for(let n=-4;n<=4;n++)v+=(n%2?-1:1)*(exp(-n*n/x)+exp(-((n+f)**2)/x));
      return v;
    }
    let v=0;
    for(let n=.5;n<5;n++)v+=4*cos(PI*n*f)**2*exp(-PI*PI*n*n*x);
    return sqrt(PI*x)*v;
  }
  // Mid-height pressure from a uniform source over the central fraction f.
  function partial(x,f){
    if(x<.05){
      const a=.5/sqrt(x);
      let v=erf(f*a/2);
      for(let n=1;n<=3;n++)v+=erf((n+f/2)*a)-erf((n-f/2)*a);
      return v/f;
    }
    let v=1;
    for(let n=1;n<6;n++){
      const z=n*PI*f;
      v+=2*exp(-4*n*n*PI*PI*x)*sin(z)/z;
    }
    return v;
  }

  // Dimensionless Green function integrated over log time. The omitted tail
  // contains the factor exp(-48) or smaller. Cache interval integrals at a
  // reproducible spacing, so history superposition is order-independent.
  function accumulated(start,g){
    const saved=[0],dl=1.6;
    const v=[.1834346424956498,.525532409916329,.7966664774136267,.9602898564975363];
    const w=[.362683783378362,.3137066458778873,.2223810344533745,.1012285362903763];
    function interval(a,b){
      const mid=(a+b)/2,half=(b-a)/2;
      let z=0;
      for(let i=0;i<4;i++){
        const h=v[i]*half;
        z+=w[i]*(g(start*exp(mid+h))+g(start*exp(mid-h)));
      }
      return z*half;
    }
    return u=>{
      if(u<=start)return 0;
      const b=log(u/start),n=Math.floor(b/dl);
      if(!Number.isFinite(b)||n>250)throw Error('domain');
      for(let i=saved.length;i<=n;i++)saved.push(saved[i-1]+interval((i-1)*dl,i*dl));
      return saved[n]+interval(n*dl,b);
    };
  }
  function geometry(id,p,alpha) {
    const {dx,dy,rw,h,kr,L,stages,length,penetration}=p;
    if(id==='ufrac')return t=>uniform(L,alpha*t);
    if(id==='multihf'){
      const spacing=length/(stages-1);
      const cross=accumulated(spacing*spacing/192,u=>{
        const a=spacing*spacing/(4*u);
        let v=0;
        for(let n=1;n<stages&&n*n*a<48;n++)v+=(stages-n)*exp(-a*n*n);
        return v*U(L,u)/(stages*stages);
      });
      return t=>uniform(L,alpha*t)/stages+cross(alpha*t);
    }
    const open=id==='box_open'||id==='open_channel';
    const pressure=accumulated(rw*rw/192,u=>{
      let H;
      if(id==='partial')H=partial(u*kr/(h*h),penetration);
      else if(id==='horizontal'||id==='horizontal_open'){
        const x=4*u*kr/(h*h);
        H=U(length/2,u)*theta(x,id==='horizontal_open')/sqrt(PI*x);
      } else if(id==='mixed_channel')H=mixed(u,dx,dy);
      else H=theta(u/(dx*dx),open)*(dy?theta(u/(dy*dy),open):1);
      return .5*exp(-rw*rw/(4*u))*H;
    });
    return t=>pressure(alpha*t);
  }
  // Transform of pD for very early fracture flow, neglecting tangential
  // diffusion in the rock. This avoids finite-panel resistance at the origin.
  function linearFracture(id,p,tD,FCD) {
    return invert(s=>{
      const a=sqrt(s*(id==='combined'?transfer(id,p,s):1));
      if(FCD===Infinity)return PI/(2*a);
      const b=sqrt(2*a/FCD);
      return PI/(FCD*b*tanh(b));
    },tD);
  }
  // Interpolate log pressure on a dimensionless grid. In a single fit the
  // expensive panel solution is independent of k, fluid properties and xf.
  const grids=new Map();
  function fracture(id,p,alpha) {
    const core=typeof module!=='undefined'?require('./pta'):OilPTA;
    const fc=id==='ifrac'?Infinity:p.fc;
    const family=id==='combined'?'combined':'hf';
    const key=[id,fc,p.omega,p.lambda].join('/');
    if(!grids.has(key)){
      if(grids.size>=32)grids.delete(grids.keys().next().value);
      grids.set(key,new Map());
    }
    const table=grids.get(key);
    function value(i){
      if(!table.has(i)){
        const time=10**(i/10);
        const scale=id==='combined'?time/transfer(id,p,1/time):time;
        const weight=max(0,min(1,(Math.log10(scale)+5)/2));
        let v=0;
        if(weight<1)v+=(1-weight)*linearFracture(id,p,time,fc);
        if(weight>0){
          // Fade in a finer mesh for the low-conductivity regime. A hard
          // switch in panel count creates a false jump in optimizer gradients.
          const fine=max(0,min(1,(.5-fc)/.25));
          const args={family,fc,omega:p.omega,lambda:p.lambda};
          if(fine<1)v+=weight*(1-fine)*core.pressure(time,args,24);
          if(fine>0)v+=weight*fine*core.pressure(time,args,56);
        }
        if(!(v>0))throw Error('domain');
        table.set(i,log(v));
      }
      return table.get(i);
    }
    return t=>{
      const x=10*Math.log10(alpha*t/(p.L*p.L)),i=Math.floor(x),f=x-i;
      const a=value(i-1),b=value(i),c=value(i+1),d=value(i+2);
      return exp(b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a))));
    };
  }
  // Validate only participating model parameters. Ignore foreign keys so
  // switching models never leaks a previous skin, storage or boundary term.
  function prepare(id,inputs){
    const info=byId.get(id);
    if(!info||!inputs)throw Error('domain');
    const p=defaults(id);
    for(const key of ['k','phi','mu','ct','h','B']){
      const v=inputs[key];
      if(!(Number.isFinite(v)&&v>0))throw Error('domain');
      p[key]=v;
    }
    for(const key of info.params){
      const [,,,low,high]=fields[key];
      if(inputs[key]!==undefined)p[key]=inputs[key];
      const v=p[key];
      if(!(Number.isFinite(v)&&v>=low&&v<=high))throw Error('domain');
    }
    if(p.phi>1||(p.stages&&!Number.isInteger(p.stages))||
      (p.rw&&((p.dx&&p.dx<5*p.rw)||(p.dy&&p.dy<5*p.rw))))throw Error('domain');
    const alpha=.0002637*p.k/(p.phi*p.mu*p.ct),amp=141.2*p.B*p.mu/(p.k*p.h);
    if(!Number.isFinite(alpha)||!Number.isFinite(amp)||alpha<=0||amp<=0)throw Error('domain');
    let pressure;
    if(['hf','ifrac','combined'].includes(id))pressure=fracture(id,p,alpha);
    else if(['linesource','fault','support','corner','mixed_corner','open_corner','wedge60'].includes(id))
      pressure=images(id,p,alpha);
    else if(['channel','open_channel','mixed_channel','box','box_open','horizontal','horizontal_open','partial','ufrac','multihf'].includes(id))
      pressure=geometry(id,p,alpha);
    else pressure=radial(id,p,alpha,amp);
    return t=>{
      if(!Number.isFinite(t)||t<0)throw Error('domain');
      if(t===0)return 0;
      const v=amp*pressure(t);
      if(!Number.isFinite(v)||v<0)throw Error('domain');
      return v;
    };
  }
  const response=(id,p,t)=>prepare(id,p)(t);
  return {catalog,fields,defaults,prepare,response};
})();
if(typeof module!=='undefined')module.exports=PTAModels;
