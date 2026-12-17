// Estimate the rim angle in camera pixels. Use palm joints, not fingertips,
// so loosely closing the hands does not change the steering angle.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function rimAngle(landmarks,aspect=16/9){
  if(landmarks?.length!==2||!Number.isFinite(aspect)||aspect<=0)return null;
  const centers=[];
  for(const hand of landmarks){
    let x=0,y=0;
    for(const i of [0,5,9,13,17]){
      const p=hand?.[i];
      if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return null;
      x+=p.x/5;y+=p.y/5;
    }
    if(x<.01||x>.99||y<.01||y>.99)return null;
    centers.push({x,y});
  }
  const [left,right]=centers.sort((a,b)=>a.x-b.x);
  if(right.x-left.x<.115)return null;
  const angle=Math.atan2(right.y-left.y,(right.x-left.x)*aspect);
  return Math.abs(angle)<1.12?angle:null;
}
export class HandWheel{
  constructor(){this.reset()}
  reset(){
    this.locked=false;this.start=null;this.zero=0;this.count=0;this.value=0;
    this.stamp=-Infinity;this.last=-Infinity;this.state='free';
  }
  sample(hands,aspect,stamp,now){
    const angle=rimAngle(hands,aspect);
    if(angle!==null&&stamp>this.stamp&&now-stamp<=250){
      const gap=stamp-this.stamp;this.stamp=stamp;
      if(!this.locked){
        if(Math.abs(angle)>.28){this.start=null;this.state='level';return}
        if(this.start===null||gap>240||Math.abs(angle-this.zero)>.11){
          this.start=stamp;this.zero=angle;this.count=1;
        }else this.zero+=(angle-this.zero)/++this.count;
        this.state='align';
        if(stamp-this.start<350||this.count<4)return;
        this.locked=true;
      }
      const raw=angle-this.zero;
      const desired=Math.sign(raw)*clamp((Math.abs(raw)-.052)/.49,0,1);
      this.value+=(desired-this.value)*(1-Math.exp(-Math.min(120,gap)/65));
      this.last=stamp;this.state='drive';return;
    }
    if(!this.locked){if(!hands||hands.length<2||now-this.stamp>250){this.start=null;this.state='free'}return}
    if(now-this.last>360){this.state='lost';this.value=0}
  }
}
