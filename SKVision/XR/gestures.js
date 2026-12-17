// Only fresh tracking samples count. A lost hand cannot complete a click.
export class PinchGate {
  constructor(){this.reset()}
  reset(){this.sample=-Infinity;this.open=0;this.close=0;this.release=0;this.armed=false;this.down=false;this.last=-Infinity}
  update(ratio,stamp,sensitivity=1,debounce=120){
    if(!Number.isFinite(ratio)||!Number.isFinite(stamp)){const was=this.down;this.reset();return was?'cancel':null}
    if(stamp<=this.sample)return null;
    if(stamp-this.sample>300){const was=this.down;this.reset();this.sample=stamp;return was?'cancel':null}
    this.sample=stamp;
    if(this.down){
      this.release=ratio>.49*sensitivity?this.release+1:0;
      if(this.release>=2){this.down=false;this.armed=false;this.open=0;this.close=0;this.last=stamp;return 'up'}
      return null;
    }
    if(ratio>.49*sensitivity){this.open++;this.close=0;if(this.open>=2)this.armed=true}
    else if(ratio<.31*sensitivity&&this.armed){if(++this.close>=2&&stamp-this.last>=debounce){this.down=true;this.release=0;return 'down'}}
    else this.close=0;
    return null;
  }
}

// Ratio of the index finger's end-to-end distance to its articulated length.
// World landmarks keep the measurement independent of camera distance and rotation.
export function indexStraightness(points){
  if(!points || ![5,6,7,8].every(i=>points[i] && [points[i].x,points[i].y,points[i].z??0].every(Number.isFinite)))return NaN;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0));
  const len=d(points[5],points[6])+d(points[6],points[7])+d(points[7],points[8]);
  return len>1e-6 ? d(points[5],points[8])/len : NaN;
}

// A deliberate click is a bend (or pinch), then release. Two clicks on the
// same stable target activate it. No dwell, stale frames, hand-loss completion
// or long-held finger repetition. All coordinates are in one eye's viewport.
export class AirDoubleGate {
  constructor({interval=1800,hold=850,gap=450}={}){Object.assign(this,{interval,hold,gap});this.reset()}
  reset(){this.stamp=-Infinity;this.first=null;this.press=null;this.openFrames=0;this.closedFrames=0;this.releaseFrames=0;this.aim=null;this.blocked=false}
  expire(now){if(this.first&&now-this.first.at>this.interval)this.first=null}
  update({pose,aim,palm,scale,stamp,valid=true}){
    if(!valid||!Number.isFinite(stamp)||!Number.isFinite(scale)||scale<10||!palm?.every(Number.isFinite)){this.reset();return null}
    if(stamp<=this.stamp)return null;
    if(stamp-this.stamp>this.gap)this.reset();
    this.stamp=stamp;this.expire(stamp);
    const near=(a,b,t)=>a&&b&&Math.hypot(a[0]-b[0],a[1]-b[1])<=t;
    if(this.press){
      // The finger can bend while the pointer remains locked. Moving the
      // whole hand a large distance or holding too long is not a mouse click.
      if(stamp-this.press.at>this.hold||!near(palm,this.press.palm,Math.max(22,this.press.scale*.65))){
        this.press=null;this.first=null;this.blocked=true;this.openFrames=0;this.aim=null;return {type:'cancel'};
      }
      if(pose!=='open'){this.releaseFrames=0;return null}
      if(++this.releaseFrames<2)return null;
      const hit=this.press.aim;this.press=null;this.releaseFrames=0;this.openFrames=0;this.aim=null;this.closedFrames=0;
      if(!aim||aim.key!==hit.key||!near(aim.point,hit.point,Math.max(28,scale*.75))){
        this.first=null;return {type:'cancel'};
      }
      if(this.first&&this.first.aim.key===hit.key&&near(this.first.aim.point,hit.point,Math.max(28,scale*.75))){
        this.first=null;return {type:'activate',aim:hit};
      }
      this.first={aim:hit,at:stamp};return {type:'first',aim:hit};
    }
    if(pose==='open'){
      this.closedFrames=0;this.blocked=false;
      if(!aim){this.aim=null;this.openFrames=0;return null}
      this.openFrames=this.aim?.key===aim.key?this.openFrames+1:1;this.aim=aim;
      return null;
    }
    if(pose==='closed'&&!this.blocked&&this.openFrames>=2&&this.aim){
      if(++this.closedFrames>=2){
        this.press={aim:this.aim,at:stamp,palm:[...palm],scale};
        this.releaseFrames=0;return {type:'press',aim:this.aim};
      }
    }else if(pose!=='neutral')this.closedFrames=0;
    return null;
  }
}
