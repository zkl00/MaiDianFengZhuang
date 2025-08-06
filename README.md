# 神策埋点SDK使用说明

## 目录
- [快速开始](#快速开始)
- [SDK配置](#sdk配置)
- [基础使用](#基础使用)
- [高级功能](#高级功能)
- [页面埋点](#页面埋点)
- [自定义事件](#自定义事件)
- [最佳实践](#最佳实践)
- [常见问题](#常见问题)

## 快速开始

### 1. 初始化SDK

在 `src/main.js` 中引入并初始化：

```javascript
import { initSensors } from './utils/sensors-init'

export function createApp() {
  const app = createSSRApp(App)
  
  // 初始化神策SDK
  initSensors(app)
  
  // ... 其他配置
  return { app }
}
```

### 2. 配置说明

SDK配置文件位于 `src/utils/sensors-init.js`：

```javascript
sensors.init({
  server_url: 'http://192.168.3.35:9301',  // 数据接收服务器地址
  show_log: true,                          // 是否显示调试日志
  app_version: '1.0.0',                    // 应用版本号
  batch_send: true,                        // 是否批量发送
  batch_size: 20,                          // 批量发送阈值
  batch_timeout: 0,                        // 批量发送延迟（毫秒）
  auto_track: {
    pageView: true,                        // 自动采集页面浏览
    mpClick: true,                         // 自动采集点击事件
    mpShare: true                          // 自动采集分享事件
  },
  ignore_pages: [],                        // 完全忽略埋点的页面路径
  ignore_auto_track_pages: [],             // 仅忽略自动采集的页面路径
  filter: (data) => {                      // 数据过滤器
    // 返回false则不发送该事件
    return true
  }
})
```

## SDK配置

### 配置参数详解

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `server_url` | String | '' | 数据接收服务器地址（必填） |
| `show_log` | Boolean | false | 是否在控制台显示调试日志 |
| `batch_send` | Boolean | true | 是否批量发送数据 |
| `batch_size` | Number | 20 | 批量发送阈值，达到此数量立即发送 |
| `batch_timeout` | Number | 0 | 批量发送延迟时间（毫秒） |
| `auto_track` | Object | {} | 自动采集配置 |
| `max_cache_size` | Number | 200 | 最大缓存事件数量 |
| `request_timeout` | Number | 10000 | 请求超时时间（毫秒） |
| `ignore_pages` | Array | [] | 完全忽略埋点的页面路径列表 |
| `ignore_auto_track_pages` | Array | [] | 仅忽略自动采集的页面路径列表 |
| `filter` | Function | null | 自定义过滤器函数 |

### 页面ID映射配置

在 `src/utils/sensors-init.js` 中配置页面ID映射：

```javascript
const PAGE_IDS = {
  'pages/index/index': '1001',                    // 首页
  'pages/search-page/search-page': '1002',        // 搜索
  'pages/user/user': '1004',                      // 个人中心
  'package-prod/pages/prod/prod': '1005',         // 商品详情页
  // ... 更多页面映射
}
```

## 基础使用

### 1. 引入SDK

在需要使用埋点的页面或组件中引入：

```javascript
import sensors from '@/utils/sensors-sdk'
```

### 2. 发送自定义事件

```javascript
// 基础事件
sensors.track('EventName', {
  property1: 'value1',
  property2: 'value2'
})

// 带用户信息的事件
sensors.track('UserAction', {
  user_id: uni.getStorageSync('bbcUserInfo')?.userId,
  action_type: 'click',
  target: 'button_name'
})
```

### 3. 用户登录/登出

```javascript
// 用户登录时调用
sensors.login(userId)

// 用户登出时调用
sensors.logout()
```

### 4. 设置用户属性

```javascript
// 设置用户属性（会覆盖之前的值）
sensors.profileSet({
  name: '张三',
  age: 25,
  gender: '男',
  vip_level: 2
})
```

### 5. 设置公共属性

```javascript
// 设置公共属性（所有事件都会携带）
sensors.registerApp({
  platform: 'h5',
  channel: 'wechat',
  environment: 'production'
})
```

## 高级功能

### 1. 数据过滤器

可以通过filter配置过滤不需要的事件：

```javascript
filter: (data) => {
  // 过滤测试事件
  if (data.event && data.event.startsWith('test_')) {
    return false
  }
  
  // 过滤特定用户
  const testUserIds = ['test001', 'test002']
  if (testUserIds.includes(data.distinct_id)) {
    return false
  }
  
  return true
}
```

### 2. 立即发送缓存数据

```javascript
// 强制发送所有缓存的事件数据
sensors.flush()
```

### 3. 获取用户标识

```javascript
// 获取当前用户的唯一标识
const distinctId = sensors.getDistinctId()
```

## 页面埋点

SDK会自动采集以下页面事件：

### 自动采集事件

1. **PageEnter** - 页面进入
   - 触发时机：页面onShow
   - 包含数据：页面路径、页面ID、页面标题、查询参数

2. **PageLeave** - 页面离开
   - 触发时机：页面onHide
   - 包含数据：页面路径、停留时长

3. **PageUnload** - 页面卸载
   - 触发时机：页面onUnload
   - 包含数据：页面路径、停留时长

4. **$MPViewScreen** - 页面浏览（SDK自动采集）
   - 触发时机：页面显示时
   - 包含数据：页面路径、查询参数

5. **$AppStart** - 应用启动
   - 触发时机：应用进入前台

6. **$AppEnd** - 应用退出
   - 触发时机：应用进入后台

## 自定义事件

### 完整示例：0元购页面埋点

```javascript
// 1. 引入SDK
import sensors from '@/utils/sensors-sdk'

// 2. 页面曝光事件
onShow(() => {
  sensors.track('ZeroBuyPageExposure', {
    page_name: '0元购列表页',
    user_id: getUserId(),
    list_count: discountList.value.length,
    referrer: getReferrer(),
    timestamp: Date.now()
  })
})

// 3. 商品点击事件
const onProductClick = (product) => {
  sensors.track('ZeroBuyProductClick', {
    zero_id: product.zeroId,
    zero_name: product.zeroName,
    shop_name: product.shopName,
    user_id: getUserId(),
    click_position: 'product_list',
    timestamp: Date.now()
  })
}

// 4. 列表加载事件
const onListLoad = async (page, size) => {
  const startTime = Date.now()
  
  try {
    const data = await loadData(page, size)
    
    sensors.track('ZeroBuyListLoaded', {
      page_number: page,
      page_size: size,
      total_items: data.length,
      load_time: Date.now() - startTime,
      is_first_page: page === 1
    })
  } catch (error) {
    sensors.track('ZeroBuyListError', {
      error_type: 'list_load_failed',
      error_message: error.message,
      load_time: Date.now() - startTime
    })
  }
}

// 5. 页面离开事件（记录停留时长）
let pageEnterTime = 0

onShow(() => {
  pageEnterTime = Date.now()
})

onHide(() => {
  if (pageEnterTime) {
    const stayDuration = Date.now() - pageEnterTime
    sensors.track('ZeroBuyPageLeave', {
      page_name: '0元购列表页',
      stay_duration: Math.round(stayDuration / 1000),
      user_id: getUserId()
    })
  }
})
```

## 最佳实践

### 1. 事件命名规范

- **事件名**：使用驼峰命名法，如 `ProductClick`、`PageView`
- **属性名**：使用下划线命名法，如 `user_id`、`page_name`
- **预置事件**：以 `$` 开头，如 `$AppStart`、`$MPViewScreen`

### 2. 必要属性建议

每个事件建议包含以下基础属性：

```javascript
{
  user_id: '',      // 用户ID
  timestamp: '',    // 时间戳
  page_name: '',    // 页面名称
  referrer: ''      // 来源页面
}
```

### 3. 性能优化

- 使用批量发送减少请求次数
- 合理设置 `batch_size` 和 `batch_timeout`
- 避免发送过大的数据对象
- 使用 filter 过滤不必要的事件

### 4. 调试技巧

```javascript
// 开启调试日志
sensors.init({
  show_log: true  // 生产环境记得关闭
})

// 查看发送的数据
sensors.track('TestEvent', { test: true })
// 控制台会显示：[SA] Track Event: TestEvent { test: true }
```

## 常见问题

### Q1: 如何判断埋点是否发送成功？

**A:** 开启 `show_log: true`，在控制台查看日志输出。成功发送会显示"数据发送成功 X条"。

### Q2: 页面路径如何获取？

**A:** SDK会自动获取，也可以手动获取：
```javascript
const pages = getCurrentPages()
const currentPage = pages[pages.length - 1]
const pagePath = currentPage.route
```

### Q3: 如何避免重复埋点？

**A:** 
- SDK内部的自动采集事件（如 `$MPViewScreen`）不要手动重复发送
- 使用 `ignore_pages` 配置忽略特定页面
- 使用 `filter` 函数过滤重复事件

### Q4: 批量发送的时机？

**A:** 
- 达到 `batch_size` 设置的数量时
- 超过 `batch_timeout` 设置的时间时
- 调用 `sensors.flush()` 时
- 应用进入后台时

### Q5: 如何处理敏感信息？

**A:** 
- 不要发送密码、身份证等敏感信息
- 使用 filter 函数过滤敏感数据
- 对必要的敏感信息进行脱敏处理

## 支持的平台

SDK支持以下平台：
- ✅ H5
- ✅ 微信小程序
- ✅ 支付宝小程序
- ✅ APP（iOS/Android）

## 注意事项

1. **服务器地址配置**：生产环境需要更新 `server_url` 为正式服务器地址
2. **调试日志**：生产环境务必关闭 `show_log`
3. **数据安全**：不要采集用户敏感信息
4. **性能考虑**：避免高频率发送事件，合理使用批量发送
5. **错误处理**：SDK内部已处理错误，发送失败会自动缓存重试

## 联系支持

如有问题或建议，请联系：
- 技术支持：[技术团队]
- 文档更新：[最新文档地址]

---

*最后更新：2024年*