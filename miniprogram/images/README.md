# 图片资源说明

本目录存放小程序所需的图片资源和SVG图标。

## SVG图标集合

项目使用SVG图标，所有图标定义在 `icons.svg` 文件中。

### 使用方法

在WXML中使用SVG图标：
```xml
<svg class="icon">
  <use href="/images/icons.svg#icon-map"></use>
</svg>
```

在CSS中设置图标样式：
```css
.icon {
  width: 24px;
  height: 24px;
  fill: currentColor;
}
```

### 可用图标列表

#### 导航相关
- `icon-map` - 地图图标
- `icon-navigation` - 导航图标
- `icon-location` - 位置图标
- `icon-route` - 路线图标

#### 功能相关
- `icon-home` - 首页图标
- `icon-spot` - 景点图标
- `icon-voice` - 语音图标
- `icon-search` - 搜索图标
- `icon-filter` - 筛选图标
- `icon-info` - 信息图标

#### 媒体控制
- `icon-play` - 播放图标
- `icon-pause` - 暂停图标

#### 用户相关
- `icon-user` - 用户图标
- `icon-history` - 历史图标
- `icon-favorite` - 收藏图标
- `icon-feedback` - 反馈图标
- `icon-about` - 关于图标

#### 系统相关
- `icon-settings` - 设置图标
- `icon-folder` - 文件夹图标
- `icon-category` - 分类图标
- `icon-arrow-right` - 右箭头图标
- `icon-empty` - 空状态图标

## 位图资源（可选）

如果需要使用PNG格式的图标，建议尺寸：

### TabBar图标（81x81px）
- `home.png` / `home-active.png`
- `map.png` / `map-active.png`
- `spot.png` / `spot-active.png`
- `user.png` / `user-active.png`

### 地图标记（48x48px）
- `marker-teaching.png` - 教学区标记
- `marker-living.png` - 生活区标记
- `marker-spot.png` - 景点标记
- `marker-admin.png` - 行政区标记

### 其他资源
- `default-avatar.png` - 默认头像（128x128px）

## 设计规范

### 颜色方案
- 主色：#1a1a1a（深黑色）
- 辅助色：#2d2d2d（深灰色）
- 文字色：#333333
- 辅助文字：#999999

### SVG图标规范
1. 使用24x24的viewBox
2. 使用2px的stroke-width
3. 使用currentColor以支持颜色继承
4. 保持简洁的路径

## 图标资源来源

推荐使用以下资源：
1. Feather Icons：https://feathericons.com/
2. Heroicons：https://heroicons.com/
3. Lucide：https://lucide.dev/

## 注意事项

1. SVG图标优先，体积小、可缩放、易于维护
2. 确保图标在不同尺寸下清晰可见
3. 使用语义化的图标ID命名
4. 保持图标风格统一
