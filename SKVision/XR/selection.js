// A second deliberate tap is required by default. No automatic repeat.
// The first tap arms a stable target, the second must match within the time window.
export class TapSelector{
  constructor(ms=1000){this.ms=ms;this.reset()}
  reset(){this.target=null;this.at=-Infinity}
  tap(target,now=performance.now(),count=2){
    if(target==null){this.reset();return false}
    if(count===1){this.reset();return true}
    if(this.target===target&&now-this.at>=35&&now-this.at<=this.ms){this.reset();return true}
    this.target=target;this.at=now;return false
  }
  pending(target,now=performance.now()){return target!=null&&target===this.target&&now-this.at<=this.ms}
}

// Dwell selection measured using fresh camera samples rather than animation frames.
// The latch stays blocked when the UI changes beneath a stationary pointer.
export class PointHoldGate {
  constructor(){this.reset()}
  reset(){this.lock=null;this.stamp=-Infinity;this.cancel()}
  cancel(){this.key=null;this.anchor=null;this.since=0;this.frames=0;this.progress=0}
  update({key,point,stamp,interval=950,tolerance=12,release=20,allowWithin=false}){
    if(!point?.every(Number.isFinite)||!Number.isFinite(stamp)){this.cancel();return false}
    if(stamp<=this.stamp)return false;
    const gap=stamp-this.stamp;this.stamp=stamp;
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(gap>450)this.cancel();
    if(this.lock){
      const moved=distance(point,this.lock.point)>=release;
      if(moved&&(key!==this.lock.key||this.lock.allowWithin))this.lock=null;
      else {this.cancel();return false}
    }
    if(key==null){this.cancel();return false}
    if(this.key!==key||!this.anchor||distance(point,this.anchor)>tolerance){
      this.key=key;this.anchor=[...point];this.since=stamp;this.frames=1;this.progress=0;return false;
    }
    this.frames++;this.progress=Math.min(1,(stamp-this.since)/Math.max(500,interval));
    if(this.progress>=1&&this.frames>=3){this.lock={key,point:[...point],allowWithin};this.cancel();return true}
    return false;
  }
}

// A move is latched, then placed only after intentional displacement and a
// stable pointing direction. Holding the original Move button never drops it.
export class PlacementGate {
  constructor(origin,{hold=1050,minimum=.045,tolerance=.018}={}){
    this.origin=[...origin];this.hold=hold;this.minimum=minimum;this.tolerance=tolerance;this.stamp=-Infinity;this.moved=false;this.pause();
  }
  pause(){this.anchor=null;this.since=0;this.frames=0;this.progress=0}
  update(direction,stamp){
    if(!direction?.every(Number.isFinite)||!Number.isFinite(stamp)){this.pause();return false}
    if(stamp<=this.stamp)return false;
    const gap=stamp-this.stamp;this.stamp=stamp;
    const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
    if(gap>450)this.pause();
    if(dist(direction,this.origin)>=this.minimum)this.moved=true;
    if(!this.moved){this.pause();return false}
    if(!this.anchor||dist(direction,this.anchor)>this.tolerance){this.anchor=[...direction];this.since=stamp;this.frames=1;this.progress=0;return false}
    this.frames++;this.progress=Math.min(1,(stamp-this.since)/this.hold);
    return this.progress>=1&&this.frames>=3;
  }
}
