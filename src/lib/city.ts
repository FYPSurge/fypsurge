import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

/** One bar of the chart the hashtag climbs. h springs towards to, k is how much it overrides the ground, g is glow. */
type Tower = { x: number; z: number; h: number; v: number; to: number; k: number; g: number };
type Show = Generator<number, void, void>;
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n)), ease = (u: number) => u * u * (3 - 2 * u), TAU = Math.PI * 2;

/**
 * The landing scene: a chrome hashtag bouncing through a city of blocks. Draws on `cv`, moves `lab` (a span and a number) above the hashtag.
 * `names` gives the hashtags and scores to act out; `still` draws one finished frame. Returns a stop function. Throws if WebGL 2 is missing.
 */
export function city(cv: HTMLCanvasElement, lab: HTMLElement, { names, still, onPlay }: { names: () => [string, number][]; still: boolean; onPlay: () => void }) {
const off = new AbortController(), signal = off.signal;
let vw = 1, vh = 1;
const r=new T.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance'});r.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.1,120);scene.background=new T.Color(0);

/* ---------- shared shader code ---------- */
const LIGHTS=9,U={hot:{value:Array.from({length:LIGHTS},()=>new T.Vector4())},HP:{value:new T.Vector3()}};
const LIT=`uniform vec4 hot[${LIGHTS}];uniform vec3 HP;const vec3 PINK=vec3(1.,.035,.26);
 vec3 spill(vec3 p,vec3 n){vec3 c=vec3(0);for(int i=0;i<${LIGHTS};i++){if(hot[i].w<.01)continue;vec3 l=vec3(hot[i].x,clamp(p.y,hot[i].y*.35,hot[i].y),hot[i].z)-p;float d=max(length(l),.05);c+=PINK*hot[i].w*(.12+.88*max(dot(n,l/d),0.))/(1.+d*d*.55);}return c;}
 float shade(vec3 p){vec2 d=p.xz-HP.xz;float up=max(HP.y-p.y,0.);return 1.-.8*exp(-dot(d,d)/(1.6+up*.9))*exp(-up*.35)*step(p.y,HP.y+.3);}
 vec3 fog(vec3 c,vec3 p){return c*(1.-smoothstep(24.,46.,distance(p,cameraPosition)));}`;
// What chrome sees from p looking along d: softboxes above, the glowing towers around it, the city below.
const ENV=`float card(vec3 d,vec3 n,vec2 s,float e){n=normalize(n);float t=dot(d,n);if(t<=.02)return 0.;vec3 u=normalize(cross(n,vec3(.02,1,.03))),v=cross(u,n);vec2 q=abs(vec2(dot(d,u),dot(d,v))/t)-s;return 1.-smoothstep(-e,e,max(q.x,q.y));}
 vec3 env(vec3 p,vec3 d){
  float y=d.y+.03*sin(d.x*3.);vec3 c=mix(vec3(.62,.64,.74),vec3(.012,.012,.018),pow(clamp(y,0.,1.),.36));
  c+=vec3(3.2,3.2,3.4)*card(d,vec3(-.55,.75,.7),vec2(.62,.30),.03)+vec3(2.,2.05,2.3)*card(d,vec3(.35,1.,.2),vec2(.9,.07),.02);
  if(y<.02){float t=max(p.y-.7,.05)/max(-d.y,.02);vec3 q=p+d*t;vec2 g=abs(fract(q.xz)-.5);float gap=mix(mix(.25,1.,smoothstep(.02,.16,min(g.x,g.y))),.8,smoothstep(1.,7.,t));
   vec3 f=(spill(q,vec3(0,1,0))*1.5+vec3(.05,.05,.062))*gap*exp(-t*.03);c=mix(f,c,smoothstep(-.02,.02,y));}
  for(int i=0;i<${LIGHTS};i++){if(hot[i].w<.05)continue;vec2 o=hot[i].xz-p.xz;float k=dot(d.xz,d.xz)+1e-4,t=dot(o,d.xz)/k;if(t<=0.)continue;
   float h=p.y+d.y*t,e=length(d.xz*t-o),a=(1.-smoothstep(.75,1.15,e))*(1.-smoothstep(-.1,.1,h-hot[i].y))*step(0.,h);c=mix(c,PINK*(.5+2.2*clamp(h/max(hot[i].y,.1),0.,1.))+vec3(.12),a*min(hot[i].w*.4,1.));}
  c+=PINK*1.6*card(d,vec3(1.,-.1,.35),vec2(.2,1.2),.1);
  return min(c,vec3(2.6));}`;

/* ---------- the city ---------- */
const NX=64,NZ=38,N=NX*NZ,OX=NX/2,OZ=NZ/2+6;
const geo=new RoundedBoxGeometry(.78,.6,.78,2,.1);geo.translate(0,.3,0);
const aH=new T.InstancedBufferAttribute(new Float32Array(N),1),aG=new T.InstancedBufferAttribute(new Float32Array(N),1);geo.setAttribute('aH',aH);geo.setAttribute('aG',aG);
const mat=new T.ShaderMaterial({uniforms:U,vertexShader:`attribute float aH,aG;varying vec3 vW,vN;varying float vT,vG;void main(){vec3 p=position;if(p.y>.3)p.y+=aH;vT=p.y/(.6+aH);vG=aG;vN=normal;vec4 w=instanceMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:LIT+`varying vec3 vW,vN;varying float vT,vG;void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW),R=reflect(-v,n);float f=pow(1.-clamp(dot(n,v),0.,1.),4.),vt=clamp(vT,0.,1.);
  vec3 c=vec3(.004)+vec3(.030,.030,.036)*max(dot(n,normalize(vec3(-.5,.75,.35))),0.)*vt;
  c+=vec3(.5,.52,.6)*(1.-smoothstep(0.,.07,abs(dot(R,normalize(vec3(-.45,.8,-.4)))-.93)))*.16;c+=f*vec3(.05,.05,.065);c*=mix(.2,1.,smoothstep(0.,.55,vt));
  c+=spill(vW,n)*(.55+f)*(1.-.85*clamp(vG,0.,1.));vec3 e=mix(PINK*.03,PINK*1.7,pow(vt,2.4));e+=vec3(1.,.4,.65)*pow(vt,16.)*.35;c=mix(c,e+c*.3,clamp(vG,0.,1.))*shade(vW);gl_FragColor=vec4(fog(c,vW),1.);}`});
const city=new T.InstancedMesh(geo,mat,N),m4=new T.Matrix4();city.frustumCulled=false;for(let i=0;i<N;i++)city.setMatrixAt(i,m4.makeTranslation(i%NX-OX,0,(i/NX|0)-OZ));scene.add(city);
const floor=new T.Mesh(new T.PlaneGeometry(120,120),new T.ShaderMaterial({uniforms:U,vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:LIT+`varying vec3 vW;void main(){gl_FragColor=vec4(fog(spill(vW,vec3(0,1,0))*.35,vW),1.);}`}));floor.rotation.x=-Math.PI/2;scene.add(floor);

/* ---------- the chrome hashtag: a raymarched shape inside an ordinary box, so it sits in the scene with real depth ---------- */
const S=1.28,FOOT=1.565,UH={...U,A:{value:0},Sq:{value:1},W:{value:.013},PX:{value:.001},inv:{value:new T.Matrix4()},VP:{value:new T.Matrix4()}};
const hash=new T.Mesh(new T.BoxGeometry(4.3,4.6,.8),new T.ShaderMaterial({uniforms:UH,transparent:true,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
 vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:LIT+ENV+`varying vec3 vP;uniform float A,Sq,W,PX;uniform mat4 inv,VP,modelMatrix;
 float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k/6.;}
 float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;}
 float map(vec3 p){p.y=p.y/Sq+.35;p.x*=mix(1.,Sq,.6);p.x-=p.y*.17-.06;float w=W*(sin(p.x*4.3+A*1.6)*sin(p.y*3.7-A*1.3)+sin(p.z*5.+p.y*2.6+A*1.2)*.6),r=.215;
  float v=min(cap(p,vec3(-.5,-1.,0),vec3(-.5,1.02,0),r),cap(p,vec3(.5,-1.,0),vec3(.5,1.7,0),r)),h=min(cap(p,vec3(-1.04,.46,0),vec3(1.04,.46,0),r),cap(p,vec3(-1.04,-.46,0),vec3(1.04,-.46,0),r));return (smin(v,h,.26)+w)*min(Sq,1./mix(1.,Sq,.6));}
 vec3 nor(vec3 p){vec2 e=vec2(1,-1)*.0016;return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
 void main(){vec3 ro=(inv*vec4(cameraPosition,1.)).xyz,rd=normalize(vP-ro);float t=length(vP-ro),t0=t,near=1e3,nt=t;bool hit=false;
  for(int i=0;i<120;i++){float d=map(ro+rd*t);if(d/t<near){near=d/t;nt=t;}if(d<.0006*t*.2){hit=true;break;}t+=d*.9;if(t>t0+5.)break;}
  if(!hit)t=nt;float cov=hit?1.:1.-smoothstep(0.,1.3,near/PX);if(cov<=.003)discard;
  vec3 p=ro+rd*t,n=nor(p),rf=reflect(rd,n);mat3 M=mat3(modelMatrix);vec3 wp=(modelMatrix*vec4(p,1.)).xyz;float s=.03;bool h2=false;vec3 q=p+n*.012;
  for(int i=0;i<22;i++){float d=map(q+rf*s);if(d<.004){h2=true;break;}s+=max(d,.014);if(s>2.6)break;}
  vec3 c;if(h2){vec3 q2=q+rf*s;c=env((modelMatrix*vec4(q2,1.)).xyz,normalize(M*reflect(rf,nor(q2))))*.72;}else c=env(wp,normalize(M*rf));
  float fr=pow(clamp(1.-dot(n,-rd),0.,1.),5.);c*=mix(vec3(.9,.9,.94),vec3(1.),fr);
  vec4 cp=VP*vec4(wp,1.);gl_FragDepth=cp.z/cp.w*.5+.5;gl_FragColor=vec4(c*cov,cov);}`}));hash.frustumCulled=false;hash.renderOrder=5;scene.add(hash);

/* ---------- coins ---------- */
const NC=44,coins=new T.InstancedMesh(new T.CylinderGeometry(.3,.3,.085,30),new T.ShaderMaterial({uniforms:U,vertexShader:`varying vec3 vW,vN,vP;void main(){vP=position;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:LIT+ENV+`varying vec3 vW,vN,vP;void main(){vec3 n=normalize(vN),v=normalize(vW-cameraPosition);float q=length(vP.xz)/.3;vec3 c=env(vW,reflect(v,n))*mix(vec3(1.,.34,.62),vec3(1.,.8,.9),step(.74,q)*step(q,.98));gl_FragColor=vec4(c+PINK*.12,1.);}`}),NC);
coins.frustumCulled=false;scene.add(coins);const coin=Array.from({length:NC},()=>({life:0,p:new T.Vector3(),v:new T.Vector3(),a:0,w:0,x:new T.Vector3(1,0,0)}));let nextCoin=0;
const burst=(p:T.Vector3,n:number)=>{for(let i=0;i<n;i++){const c=coin[nextCoin++%NC],a=Math.random()*TAU,s=1.5+Math.random()*3.6;c.life=2.4;c.p.set(p.x,p.y+1,p.z);c.v.set(Math.cos(a)*s,6+Math.random()*5,Math.sin(a)*s*.8+1.2);c.a=Math.random()*9;c.w=5+Math.random()*9;c.x.set(Math.random()-.5,Math.random()*.4,Math.random()-.5).normalize()}};

/* ---------- towers: 2x2 blocks on springs ---------- */
const tower=(x:number,z:number):Tower=>({x,z,h:.3,v:0,to:0,k:0,g:0});
const bars=[0,3,6,9].map(x=>tower(x,-6)),HEIGHT=[.9,1.7,2.8,4.5],spots=[tower(-99,-99),tower(-99,-99)],all=[...bars,...spots];let spot=0;
const FAR=[{x:-6,z:-16,H:4.5,at:0},{x:17,z:-15,H:5,at:3.4},{x:3,z:-20,H:4,at:6.2}]; // quiet charts rising in the distance
const top=(w:Tower)=>.6+Math.max(w.h,.12);
const kick=(w:Tower,to:number,v:number)=>{w.to=to;w.v=v};
const rings:{x:number;z:number;t:number;amp:number}[]=[];const pound=(x:number,z:number,amp:number)=>{rings.push({x,z,t:0,amp});if(rings.length>5)rings.shift();shake=Math.max(shake,amp*.16);qv=-6-amp*4};

/* ---------- the show: each yield is a wait in seconds ---------- */
const P=new T.Vector3(1,9,-5);
let on:Tower|null=null,hop:{a:T.Vector3;b:Tower;u:number;d:number;arc:number;t0:number;t1:number;s0:number;s1:number}|null=null,q=1,qv=0,turn=0,spin=0,shake=0,score=0,scoreTo=0,name='',nth=0,wait=0,clock=0,show=0,shown=0,follow=2,followX=1;
function*leap(w:Tower,d:number,arc:number,flips:number,spins=0):Show{if(on){qv=-5;yield .11}hop={a:P.clone(),b:w,u:0,d,arc,t0:turn%TAU,t1:-TAU*flips,s0:spin%TAU,s1:TAU*spins};w.k=Math.max(w.k,.01);on=null;qv=5;yield d;hop=null;on=w;turn=spin=0}
const fresh=()=>{const all=names(),n=all[nth++%all.length]??['',0];name=n[0];score=scoreTo=n[1]*.32;return n[1]};
function*run(first:boolean):Show{
 bars.forEach(b=>b.to=0);yield*leap(bars[0],first?.75:1.15,first?.4:2.6,first?0:1);pound(P.x,P.z,first?1.5:1.1);const best=fresh();yield .45;shown=1;
 for(let i=0;i<4;i++){if(i){yield*leap(bars[i],.58,1.2+i*.2,i%2);pound(P.x,P.z,.5+i*.12)}kick(bars[i],HEIGHT[i]*(i===3?.6:1),9+i*2);scoreTo=best*[.47,.63,.8,.89][i];yield .24}
 shown=0;kick(bars[3],HEIGHT[3],17);yield*leap(bars[3],1.25,1.7,1,2);shown=1;pound(P.x,P.z,1.4);scoreTo=best;burst(P,26);yield 2.9;shown=0;yield .15}
function*strike(w:Tower):Show{shown=0;bars.forEach(b=>b.to=0);const far=Math.hypot(w.x-P.x,w.z-P.z);yield*leap(w,clamp(.5+far*.035,.55,1),1.6+far*.16,1,far>7?1:0);const best=fresh();shown=1;pound(P.x,P.z,1.3);yield .1;kick(w,1.8+Math.random()*1.2,14);scoreTo=best;burst(P,16);yield 1.9;shown=0;yield .1;w.to=0}
function*forever(first:boolean):Show{for(;;){yield*run(first);first=false}}
let act=forever(true);
const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),-.6),pt=new T.Vector2(9,9),hit=new T.Vector3(),mouse=new T.Vector3(99,0,99);let mx=0,my=0,sx=0,sy=0,near=0,over=false;
const aim=(e:PointerEvent|MouseEvent)=>{const b=cv.getBoundingClientRect();mx=clamp((e.clientX-b.left)/b.width*2-1,-1);my=clamp((e.clientY-b.top)/b.height*2-1,-1);pt.set(mx,-my);over=e.target===cv&&(e as PointerEvent).pointerType!=='touch';ray.setFromCamera(pt,cam);const{origin:o,direction:d}=ray.ray;if(!ray.ray.intersectPlane(plane,hit)||hit.z<-18)hit.copy(o).addScaledVector(d,(o.z+14)/-d.z);return hit};
addEventListener('pointermove',e=>{mouse.copy(aim(e))},{signal,passive:true});document.documentElement.addEventListener('pointerleave',()=>{over=false},{signal});
cv.addEventListener('click',e=>{if(still)return;aim(e);onPlay();const w=spots[spot^=1];w.to=0;w.x=clamp(Math.round(hit.x-.5),-14,20);w.z=clamp(Math.round(hit.z-.5),-18,3);w.h=.3;w.v=0;
 act=(function*(w:Tower):Show{yield*strike(w);yield*forever(false)})(w);wait=0;},{signal});

const step=(dt:number)=>{
 clock+=dt;wait-=dt;while(wait<=0)wait+=act.next().value||.01;
 for(const w of all){w.v+=((w.to||.3)-w.h)*130*dt-w.v*11*dt;w.h+=w.v*dt;const act=w.to>0||on===w||hop?.b===w;w.k+=((act||w.h>.8?1:0)-w.k)*Math.min(1,dt*9);w.g+=((w.to>0?1:0)-w.g)*Math.min(1,dt*(w.to?14:5))}
 for(const g of rings)g.t+=dt;
 if(hop){hop.u=Math.min(1,hop.u+dt/hop.d);const u=hop.u,e=ease(u);P.set(T.MathUtils.lerp(hop.a.x,hop.b.x+.5,u),T.MathUtils.lerp(hop.a.y,top(hop.b),e)+hop.arc*4*u*(1-u),T.MathUtils.lerp(hop.a.z,hop.b.z+.5,u));turn=T.MathUtils.lerp(hop.t0,hop.t1,e);spin=T.MathUtils.lerp(hop.s0,hop.s1,e)}
 else if(on)P.y=top(on);
 qv+=(1-q)*240*dt-qv*11*dt;q=clamp(q+qv*dt,.55,1.4);shake*=Math.exp(-dt*7);score+=(scoreTo-score)*Math.min(1,dt*7);show+=(shown-show)*Math.min(1,dt*11);follow+=(P.y-follow)*Math.min(1,dt*2.6);followX+=(P.x-followX)*Math.min(1,dt*3);
 sx+=(mx-sx)*Math.min(1,dt*4);sy+=(my-sy)*Math.min(1,dt*4);near+=((over?1:0)-near)*Math.min(1,dt*5);
 for(const c of coin)if(c.life>0){c.life-=dt;c.v.y-=15*dt;c.p.addScaledVector(c.v,dt);c.a+=c.w*dt;if(c.p.y<1&&c.v.y<0){c.p.y=1;c.v.y*=-.42;c.v.x*=.6;c.v.z*=.6}}
};
const quat=new T.Quaternion(),one=new T.Vector3(),head=new T.Vector3();
const draw=()=>{
 const t=clock,narrow=vw<700,sq=vw/vh<1.35,a=t*.03;
 cam.fov=narrow?46:sq?38:30;cam.position.set((narrow?followX-7:-6)+Math.sin(a)*1.5+sx*1.6,8.4-sy*.8+(follow-2)*.12,narrow?20:18);cam.lookAt(narrow?followX:sq?2.6:1.2,(narrow?-.4:2.75)+(follow-2)*(narrow?.6:.47)+Math.sin(t*70)*shake*.35,-6);cam.updateProjectionMatrix();cam.updateMatrixWorld();
 all.forEach((w,i)=>U.hot.value[i].set(w.x+.5,w.h+.6,w.z+.5,w.g*(1.2+Math.max(w.h,0)*.9)));
 const far=FAR.map((f,i)=>{const u=(t+f.at)%9.5,up=(1-(1-clamp((u-.5)/2.2))**4)*(1-clamp((u-8.3)/1.1)**2);U.hot.value[6+i].set(f.x,f.H*up+.6,f.z,up*3);return{...f,up}});
 for(let i=0;i<N;i++){const x=i%NX-OX,z=(i/NX|0)-OZ;let h=.18+.5*(Math.sin(x*.55+t*.5+Math.sin(z*.4)*2)*Math.sin(z*.62-t*.36+x*.13)*.5+.5)+.28*((Math.sin(x*91.7+z*47.3)*43758.5)%1+1)%1,g=0;
  for(const f of far)if(z===f.z&&x<=f.x&&x>f.x-8){const k=Math.exp(-(f.x-x)*.42);h=Math.max(h,f.H*k*clamp(f.up*1.35-(1-k)*.35));g=Math.max(g,f.up*(x===f.x?1:k*.8))}
  for(const w of rings){const d=Math.hypot(x-w.x,z-w.z)-w.t*10,e=Math.exp(-d*d*.5-w.t*1.5)*w.amp;h+=e*1.5;g+=e*.3}
  if(near>.01){const e=Math.exp(-((x-mouse.x)**2+(z-mouse.z)**2)/3.2)*near;h+=e*1.1;g+=e*.28}
  for(const w of all)if((x===w.x||x===w.x+1)&&(z===w.z||z===w.z+1)){h+=(Math.max(w.h,.12)-h)*w.k;g=Math.max(g*(1-w.k),w.g)}
  aH.array[i]=h;aG.array[i]=g}aH.needsUpdate=aG.needsUpdate=true;
 hash.scale.setScalar(S);hash.rotation.set(.04+sy*.12,-.22+Math.sin(t*1.1)*.16+sx*.45+spin,turn+Math.sin(t*1.7)*.02,'YXZ');hash.position.set(P.x+.1,P.y+FOOT*S*q,P.z);hash.updateMatrixWorld();
 UH.inv.value.copy(hash.matrixWorld).invert();UH.VP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);UH.PX.value=2*Math.tan(cam.fov*Math.PI/360)/cv.height;UH.A.value=t;UH.Sq.value=q;UH.W.value=.011+Math.min(Math.abs(qv)*.004,.03);U.HP.value.copy(P);
 coin.forEach((c,i)=>coins.setMatrixAt(i,m4.compose(c.p,quat.setFromAxisAngle(c.x,c.a),one.setScalar(clamp(c.life*3)))));coins.instanceMatrix.needsUpdate=true;
 comp!.render();
 head.set(P.x+.2,P.y+FOOT*S*2+.35,P.z).project(cam);lab.firstElementChild!.textContent='#'+name;lab.lastElementChild!.textContent=String(Math.round(score));lab.style.opacity=name?String(clamp(show*1.4)):'0';const hw=lab.offsetWidth/2+16;lab.style.transform=`translate(${clamp((head.x+1)/2*vw,hw,vw-hw)}px,${Math.max(narrow?112:70,(1-head.y)/2*vh)}px) translate(-50%,-100%) scale(${.7+.3*show})`};

// Full sharpness first; if this computer can't keep up, draw fewer pixels.
const SHARP=[1.75,1.25,.9,.65];let sharp=0,comp:EffectComposer|undefined;
const free=()=>{comp?.passes.forEach(p=>p.dispose());comp?.dispose()};
const size=()=>{vw=cv.clientWidth||1;vh=cv.clientHeight||1;const d=Math.min(devicePixelRatio||1,SHARP[sharp]);r.setPixelRatio(d);r.setSize(vw,vh,false);cam.aspect=vw/vh;free();comp=new EffectComposer(r,new T.WebGLRenderTarget(vw*d,vh*d,{type:T.HalfFloatType,samples:4}));comp.addPass(new RenderPass(scene,cam));comp.addPass(new UnrealBloomPass(new T.Vector2(vw,vh),.34,.7,.95));comp.addPass(new OutputPass());if(still)draw()};
if(still)for(let i=0;i<7.9*120;i++)step(1/120);
size();const ro=new ResizeObserver(()=>{if(cv.clientWidth!==vw||cv.clientHeight!==vh)size()});ro.observe(cv);
let raf=0,last=0,left=0,frames=0,slow=0;
const go=(n:number)=>{raf=requestAnimationFrame(go);const dt=last?n-last:0;last=n;
 if(dt>0&&dt<250&&++frames>30){slow+=dt;if(frames===90){if(slow/60>22&&sharp<SHARP.length-1){sharp++;size()}frames=slow=0}}
 left+=clamp(dt/1e3,0,.1);while(left>0){step(1/120);left-=1/120}draw()};
const io=new IntersectionObserver(([e])=>{cancelAnimationFrame(raf);last=0;if(e.isIntersecting&&!still)raf=requestAnimationFrame(go)});io.observe(cv); // rests when scrolled away
return()=>{off.abort();ro.disconnect();io.disconnect();cancelAnimationFrame(raf);free();scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose()}});r.dispose()};
}
