const fs = require('fs')
const zlib = require('zlib')
const path = require('path')

function crc32(buf) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0)
  }
  return (c ^ 0xFFFFFFFF) >>> 0
}

function chunk(type, data) {
  const l = Buffer.alloc(4); l.writeUInt32BE(data.length, 0)
  const t = Buffer.from(type)
  const cr = Buffer.alloc(4); cr.writeUInt32BE(crc32(Buffer.concat([t, data])), 0)
  return Buffer.concat([l, t, data, cr])
}

function makePNG(w, h, drawFn) {
  const px = Buffer.alloc(w * h * 4, 0)

  const ctx = {
    set(x, y, r, g, b, a) {
      x = Math.round(x); y = Math.round(y)
      if (x < 0 || x >= w || y < 0 || y >= h) return
      const o = (y * w + x) * 4
      const oA = px[o+3]/255, nA = a/255, out = nA + oA*(1-nA)
      if (!out) return
      px[o]   = Math.round((r*nA + px[o]*oA*(1-nA))/out)
      px[o+1] = Math.round((g*nA + px[o+1]*oA*(1-nA))/out)
      px[o+2] = Math.round((b*nA + px[o+2]*oA*(1-nA))/out)
      px[o+3] = Math.round(out*255)
    },
    line(x0,y0,x1,y1,r,g,b,th) {
      const d = Math.sqrt((x1-x0)**2+(y1-y0)**2)
      const s = Math.max(Math.ceil(d*2),1)
      for (let i=0;i<=s;i++) {
        const t=i/s, cx=x0+(x1-x0)*t, cy=y0+(y1-y0)*t, rad=th/2
        for (let dy=-rad-1;dy<=rad+1;dy++) for (let dx=-rad-1;dx<=rad+1;dx++) {
          const dd = Math.sqrt(dx*dx+dy*dy)
          if (dd<=rad) { const a=dd>rad-0.5?Math.max(0,(rad-dd)*2):1; ctx.set(cx+dx,cy+dy,r,g,b,Math.round(a*255)) }
        }
      }
    },
    circle(cx,cy,rad,r,g,b,th) {
      const s = Math.ceil(rad*8)
      for (let i=0;i<s;i++) {
        const a1=(i/s)*Math.PI*2, a2=((i+1)/s)*Math.PI*2
        ctx.line(cx+Math.cos(a1)*rad,cy+Math.sin(a1)*rad, cx+Math.cos(a2)*rad,cy+Math.sin(a2)*rad, r,g,b,th)
      }
    },
    fill(cx,cy,rad,r,g,b) {
      for (let y=-rad-1;y<=rad+1;y++) for (let x=-rad-1;x<=rad+1;x++) {
        const d=Math.sqrt(x*x+y*y)
        if (d<=rad) { const a=d>rad-0.7?Math.max(0,(rad-d)/0.7):1; ctx.set(cx+x,cy+y,r,g,b,Math.round(a*255)) }
      }
    },
    arc(cx,cy,rad,startA,endA,r,g,b,th) {
      const s = Math.ceil(Math.abs(endA-startA)/(Math.PI*2) * rad * 8)
      for (let i=0;i<s;i++) {
        const a1=startA+(endA-startA)*i/s, a2=startA+(endA-startA)*(i+1)/s
        ctx.line(cx+Math.cos(a1)*rad,cy+Math.sin(a1)*rad, cx+Math.cos(a2)*rad,cy+Math.sin(a2)*rad, r,g,b,th)
      }
    },
    tri(x0,y0,x1,y1,x2,y2,r,g,b) {
      const minY=Math.floor(Math.min(y0,y1,y2)), maxY=Math.ceil(Math.max(y0,y1,y2))
      for (let y=minY;y<=maxY;y++) {
        const minX=Math.floor(Math.min(x0,x1,x2)), maxX=Math.ceil(Math.max(x0,x1,x2))
        for (let x=minX;x<=maxX;x++) {
          const d0=(x1-x0)*(y-y0)-(y1-y0)*(x-x0)
          const d1=(x2-x1)*(y-y1)-(y2-y1)*(x-x1)
          const d2=(x0-x2)*(y-y2)-(y0-y2)*(x-x2)
          if ((d0>=0&&d1>=0&&d2>=0)||(d0<=0&&d1<=0&&d2<=0)) ctx.set(x,y,r,g,b,255)
        }
      }
    }
  }

  drawFn(ctx, w, h)

  const raw = Buffer.alloc(h*(1+w*4))
  for (let y=0;y<h;y++) { raw[y*(1+w*4)]=0; px.copy(raw,y*(1+w*4)+1,y*w*4,(y+1)*w*4) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w,0); ihdr.writeUInt32BE(h,4); ihdr[8]=8; ihdr[9]=6
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}

const D = [51,51,51]
const W = [255,255,255]
const G = [153,153,153]
const T = 2.5

const icons = {
  'icon-map.png': (c,w,h) => {
    const [r,g,b]=W
    c.line(8,10,14,6,r,g,b,T); c.line(14,6,14,34,r,g,b,T)
    c.line(14,6,26,10,r,g,b,T); c.line(26,10,26,34,r,g,b,T)
    c.line(26,10,32,6,r,g,b,T); c.line(32,6,32,30,r,g,b,T)
    c.line(8,10,8,34,r,g,b,T); c.line(8,34,14,30,r,g,b,T)
    c.line(14,34,14,30,r,g,b,1); c.line(14,30,26,34,r,g,b,T)
    c.line(26,34,32,30,r,g,b,T)
  },
  'icon-nav.png': (c,w,h) => {
    const [r,g,b]=W
    c.tri(20,4, 6,36, 20,26, r,g,b)
    c.tri(20,4, 34,36, 20,26, r,g,b)
  },
  'icon-nav-dark.png': (c,w,h) => {
    const [r,g,b]=D
    c.tri(20,4, 6,36, 20,26, r,g,b)
    c.tri(20,4, 34,36, 20,26, r,g,b)
  },
  'icon-marker-white.png': (c,w,h) => {
    const [r,g,b]=W
    c.circle(20,16,10,r,g,b,T); c.fill(20,16,3,r,g,b)
    c.line(13,24,20,36,r,g,b,T); c.line(27,24,20,36,r,g,b,T)
  },
  'icon-marker-dark.png': (c,w,h) => {
    const [r,g,b]=D
    c.circle(20,16,10,r,g,b,T); c.fill(20,16,3,r,g,b)
    c.line(13,24,20,36,r,g,b,T); c.line(27,24,20,36,r,g,b,T)
  },
  'icon-marker-gray.png': (c,w,h) => {
    const [r,g,b]=G
    c.circle(20,16,10,r,g,b,T); c.fill(20,16,3,r,g,b)
    c.line(13,24,20,36,r,g,b,T); c.line(27,24,20,36,r,g,b,T)
  },
  'icon-mic.png': (c,w,h) => {
    const [r,g,b]=D
    c.circle(20,14,6,r,g,b,T)
    c.arc(20,20,10,-Math.PI*0.1,Math.PI*1.1,r,g,b,T)
    c.line(20,30,20,36,r,g,b,T); c.line(14,36,26,36,r,g,b,T)
  },
  'icon-route.png': (c,w,h) => {
    const [r,g,b]=D
    c.fill(10,10,4,r,g,b); c.fill(30,30,4,r,g,b)
    c.arc(18,14,8,Math.PI*0.5,Math.PI*1.5,r,g,b,T)
    c.arc(22,26,8,-Math.PI*0.5,Math.PI*0.5,r,g,b,T)
    c.line(18,6,22,18,r,g,b,T); c.line(18,22,22,34,r,g,b,T)
  },
  'icon-nearby.png': (c,w,h) => {
    const [r,g,b]=D
    c.fill(20,20,5,r,g,b)
    c.circle(20,20,10,r,g,b,T)
    c.circle(20,20,16,r,g,b,1.5)
    c.line(20,2,20,6,r,g,b,T); c.line(20,34,20,38,r,g,b,T)
    c.line(2,20,6,20,r,g,b,T); c.line(34,20,38,20,r,g,b,T)
  },
  'icon-empty.png': (c,w,h) => {
    const [r,g,b]=[204,204,204]
    c.circle(20,18,12,r,g,b,T)
    c.line(12,12,28,24,r,g,b,T)
    c.line(14,30,26,30,r,g,b,1.5)
    c.line(16,34,24,34,r,g,b,1.5)
  },
  'icon-fire.png': (c,w,h) => {
    const [r,g,b]=W
    c.line(20,6,14,20,r,g,b,T); c.line(14,20,18,16,r,g,b,T)
    c.line(18,16,12,30,r,g,b,T)
    c.line(20,6,26,20,r,g,b,T); c.line(26,20,22,16,r,g,b,T)
    c.line(22,16,28,30,r,g,b,T)
    c.arc(20,30,8,0,Math.PI,r,g,b,T)
  },
  'icon-pause.png': (c,w,h) => {
    const [r,g,b]=W
    c.line(14,10,14,30,r,g,b,4); c.line(26,10,26,30,r,g,b,4)
  },
  'icon-play.png': (c,w,h) => {
    const [r,g,b]=W
    c.tri(12,8, 12,32, 32,20, r,g,b)
  },
  'icon-audio-wave.png': (c,w,h) => {
    const [r,g,b]=D
    c.line(8,14,8,26,r,g,b,3); c.line(15,10,15,30,r,g,b,3)
    c.line(22,6,22,34,r,g,b,3); c.line(29,10,29,30,r,g,b,3); c.line(36,14,36,26,r,g,b,3)
  },
  'icon-clock.png': (c,w,h) => {
    const [r,g,b]=D
    c.circle(20,20,14,r,g,b,T)
    c.line(20,10,20,20,r,g,b,T); c.line(20,20,28,24,r,g,b,T)
  },
  'icon-phone.png': (c,w,h) => {
    const [r,g,b]=D
    c.line(10,6,10,34,r,g,b,T); c.line(30,6,30,34,r,g,b,T)
    c.line(10,6,30,6,r,g,b,T); c.line(10,34,30,34,r,g,b,T)
    c.line(10,10,30,10,r,g,b,1.5); c.line(10,30,30,30,r,g,b,1.5)
    c.fill(20,32,2,r,g,b)
  },
  'icon-headphones.png': (c,w,h) => {
    const [r,g,b]=D
    c.arc(20,18,14,Math.PI,0,r,g,b,T)
    c.line(6,18,6,30,r,g,b,T); c.line(34,18,34,30,r,g,b,T)
    c.line(6,24,12,24,r,g,b,4); c.line(6,30,12,30,r,g,b,4)
    c.line(6,24,6,30,r,g,b,4); c.line(12,24,12,30,r,g,b,4)
    c.line(28,24,34,24,r,g,b,4); c.line(28,30,34,30,r,g,b,4)
    c.line(28,24,28,30,r,g,b,4); c.line(34,24,34,30,r,g,b,4)
  },
  'icon-history.png': (c,w,h) => {
    const [r,g,b]=D
    c.circle(22,20,14,r,g,b,T)
    c.line(22,10,22,20,r,g,b,T); c.line(22,20,30,24,r,g,b,T)
    c.line(8,14,4,10,r,g,b,T); c.line(4,10,4,18,r,g,b,T); c.line(4,10,10,10,r,g,b,T)
  },
  'icon-heart.png': (c,w,h) => {
    const [r,g,b]=D
    c.arc(14,16,7,-Math.PI,0,r,g,b,T)
    c.arc(26,16,7,-Math.PI,0,r,g,b,T)
    c.line(7,16,20,34,r,g,b,T); c.line(33,16,20,34,r,g,b,T)
  },
  'icon-chat.png': (c,w,h) => {
    const [r,g,b]=D
    c.line(6,8,34,8,r,g,b,T); c.line(6,8,6,26,r,g,b,T)
    c.line(34,8,34,26,r,g,b,T); c.line(6,26,34,26,r,g,b,T)
    c.line(10,26,6,34,r,g,b,T)
    c.fill(14,17,2,r,g,b); c.fill(20,17,2,r,g,b); c.fill(26,17,2,r,g,b)
  },
  'icon-info.png': (c,w,h) => {
    const [r,g,b]=D
    c.circle(20,20,14,r,g,b,T)
    c.fill(20,12,2,r,g,b)
    c.line(20,18,20,30,r,g,b,T)
  },
  'icon-user.png': (c,w,h) => {
    const [r,g,b]=G
    c.circle(20,20,18,r,g,b,T)
    c.circle(20,15,6,r,g,b,T)
    c.arc(20,38,14,Math.PI+0.3,2*Math.PI-0.3,r,g,b,T)
  },
  'icon-search-gray.png': (c,w,h) => {
    const [r,g,b]=G
    c.circle(16,16,9,r,g,b,T)
    c.line(23,23,32,32,r,g,b,T)
  },
  'icon-nav-white.png': (c,w,h) => {
    const [r,g,b]=W
    c.tri(20,4, 6,36, 20,26, r,g,b)
    c.tri(20,4, 34,36, 20,26, r,g,b)
  }
}

const outDir = path.join(__dirname, '..', 'images')
for (const [name, fn] of Object.entries(icons)) {
  const png = makePNG(40, 40, fn)
  fs.writeFileSync(path.join(outDir, name), png)
  console.log(`${name} (${png.length}b)`)
}
console.log('All icons done!')
