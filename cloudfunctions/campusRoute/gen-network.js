/**
 * 路网生成工具 - 从百度步行路线 API 获取真实道路坐标点，生成 campus-network.js
 * 
 * 使用方法：
 *   1. 在下方 routeDefs 数组里添加你要跑的路线（起点终点坐标，GCJ-02）
 *   2. 在 cloudfunctions/campusRoute/ 目录下运行：node gen-network.js
 *   3. 会自动生成新的 campus-network.js
 *   4. 然后重新上传部署 campusRoute 云函数即可
 * 
 * 加新路线：在 routeDefs 里加一行 [起点纬度, 起点经度, 终点纬度, 终点经度]
 * 坐标用 GCJ-02（腾讯/高德地图坐标），脚本会自动转 BD-09 调百度 API 再转回来
 */

const http = require('http');
const fs = require('fs');
const PI = Math.PI, X_PI = PI * 3000 / 180;

// ===== 百度地图 AK =====
const AK = 'PaldwueVY3N9wH4wlUKoeLD4YucyZA7W';

// ===== 要跑的路线（GCJ-02 坐标）=====
// 格式：[起点纬度, 起点经度, 终点纬度, 终点经度]
// 加更多路线就能覆盖更多校园道路
const routeDefs = [
  [25.304810, 110.419450, 25.319599, 110.416320],  // 南门 → 北门
  [25.304710, 110.410109, 25.313314, 110.418835],  // 西门 → 图书馆
  [25.304710, 110.410109, 25.319599, 110.416320],  // 西门 → 北门
  [25.304810, 110.419450, 25.304710, 110.410109],  // 南门 → 西门
  // ↓↓↓ 在这里加新路线 ↓↓↓
  // [起点lat, 起点lng, 终点lat, 终点lng],  // 备注
];

// ===== 关键地标命名（距离 < 20m 的节点会用这个名字）=====
const landmarks = [
  { lat: 25.304810, lng: 110.419450, name: '南大门' },
  { lat: 25.304710, lng: 110.410109, name: '西门' },
  { lat: 25.319599, lng: 110.416320, name: '北门' },
  { lat: 25.313314, lng: 110.418835, name: '图书馆附近' },
  // ↓↓↓ 在这里加新地标 ↓↓↓
  // { lat: 纬度, lng: 经度, name: '名称' },
];

// ===== 以下不用改 =====

function bd09ToGcj02(lat, lng) {
  const x = lng - 0.0065, y = lat - 0.006;
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI);
  const t = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI);
  return { lat: z * Math.sin(t), lng: z * Math.cos(t) };
}

function gcj02ToBd09(lat, lng) {
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
  const t = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
  return { lat: z * Math.sin(t) + 0.006, lng: z * Math.cos(t) + 0.0065 };
}

function calcDist(a, b) {
  const R = 6371000, dLat = (b.lat - a.lat) * PI / 180, dLng = (b.lng - a.lng) * PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * PI / 180) * Math.cos(b.lat * PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function getRoutePoints(fLat, fLng, tLat, tLng) {
  return new Promise((resolve, reject) => {
    const o = gcj02ToBd09(fLat, fLng), d = gcj02ToBd09(tLat, tLng);
    const url = 'http://api.map.baidu.com/direction/v2/walking?origin=' + o.lat + ',' + o.lng + '&destination=' + d.lat + ',' + d.lng + '&ak=' + AK;
    http.get(url, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(data);
          if (j.status !== 0) { console.error('百度API错误:', j.message); return resolve([]); }
          const pts = [];
          for (const step of j.result.routes[0].steps) {
            if (step.path) {
              for (const p of step.path.split(';')) {
                const [lngS, latS] = p.split(',');
                const gcj = bd09ToGcj02(parseFloat(latS), parseFloat(lngS));
                pts.push({ lat: +gcj.lat.toFixed(6), lng: +gcj.lng.toFixed(6) });
              }
            }
          }
          resolve(pts);
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

(async () => {
  console.log('开始从百度 API 获取道路坐标...\n');

  const routeChains = [];
  for (let i = 0; i < routeDefs.length; i++) {
    const [fLat, fLng, tLat, tLng] = routeDefs[i];
    const pts = await getRoutePoints(fLat, fLng, tLat, tLng);
    console.log('路线 ' + (i + 1) + ': ' + pts.length + ' 个道路点');
    routeChains.push(pts);
  }

  // 合并去重（距离 < 5m 视为同一点）
  const allNodes = [];
  function findOrAdd(p) {
    for (let i = 0; i < allNodes.length; i++) {
      if (calcDist(allNodes[i], p) < 5) return i;
    }
    allNodes.push(p);
    return allNodes.length - 1;
  }

  const edgeSet = new Set();
  for (const chain of routeChains) {
    let prev = -1;
    for (const p of chain) {
      const idx = findOrAdd(p);
      if (prev >= 0 && prev !== idx) {
        const a = Math.min(prev, idx), b = Math.max(prev, idx);
        edgeSet.add(a + ',' + b);
      }
      prev = idx;
    }
  }

  console.log('\n合并后: ' + allNodes.length + ' 个节点, ' + edgeSet.size + ' 条边');

  // 命名
  function getNodeName(n, idx) {
    for (const lm of landmarks) {
      if (calcDist(n, lm) < 20) return lm.name;
    }
    return '路口' + idx;
  }

  // 生成文件
  let code = '/**\n';
  code += ' * 桂林电子科技大学花江校区 - 校园路网数据\n';
  code += ' * 由 gen-network.js 自动生成，坐标取自百度步行路线 API\n';
  code += ' * 生成时间: ' + new Date().toLocaleString('zh-CN') + '\n';
  code += ' * 节点数: ' + allNodes.length + '  边数: ' + edgeSet.size + '\n';
  code += ' */\n\n';
  code += 'const nodes = [\n';

  allNodes.forEach((n, i) => {
    const name = getNodeName(n, i);
    const typeStr = (name === '南大门' || name === '西门' || name === '北门') ? 'gate' : 'cross';
    code += "  { id: 'p" + i + "', name: '" + name + "', lat: " + n.lat + ", lng: " + n.lng + ", type: '" + typeStr + "' },\n";
  });

  code += ']\n\nconst edges = [\n';
  for (const e of edgeSet) {
    const [a, b] = e.split(',');
    code += "  ['p" + a + "','p" + b + "'],\n";
  }

  code += ']\n\n';
  code += 'function calcDistance(lat1,lng1,lat2,lng2){\n';
  code += '  const R=6371000,dLat=(lat2-lat1)*Math.PI/180,dLng=(lng2-lng1)*Math.PI/180\n';
  code += '  const a=Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2\n';
  code += '  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))\n';
  code += '}\n\n';
  code += 'function buildGraph(){\n';
  code += '  const nodeMap={}\n';
  code += '  nodes.forEach(n=>{nodeMap[n.id]=n})\n';
  code += '  const edgeObjs=edges\n';
  code += '    .filter(([a,b])=>nodeMap[a]&&nodeMap[b])\n';
  code += '    .map(([a,b])=>({from:a,to:b,distance:calcDistance(nodeMap[a].lat,nodeMap[a].lng,nodeMap[b].lat,nodeMap[b].lng)}))\n';
  code += '  return {nodes,edges:edgeObjs}\n';
  code += '}\n\n';
  code += 'module.exports={nodes,edges,buildGraph,calcDistance}\n';

  fs.writeFileSync(__dirname + '/campus-network.js', code);
  console.log('\n✅ campus-network.js 已生成！');
  console.log('下一步：重新上传部署 campusRoute 云函数');
})();
