/**
 * Vue3 + UniApp 神策埋点SDK
 * 支持 App / 小程序 / H5
 * @version 1.0.0
 */

// utils/sensors-sdk.js
class SensorsUniApp {
  constructor() {
    // SDK 配置项
    this.config = {
      server_url: '',           // 数据接收服务器地址
      show_log: false,          // 是否显示调试日志
      batch_send: true,         // 是否批量发送数据
      batch_size: 20,           // 批量发送阈值（达到此数量立即发送）
      batch_timeout: 0,      // 批量发送延迟时间（毫秒）
      persist_prefix: 'sa_',    // 本地存储前缀
      auto_track: {},           // 自动采集配置
      max_cache_size: 200,      // 最大缓存事件数量
      request_timeout: 10000,   // 请求超时时间（毫秒）
      platform: this.getPlatform() // 当前运行平台
    }
    
    // 数据缓存队列
    this.cache = []
    // 批量发送定时器
    this.timer = null
    // 发送状态标记
    this.sending = false
    // 公共属性（每个事件都会携带）
    this.superProperties = {}
    // 用户唯一标识（先初始化为null，在init中恢复）
    this.distinctId = null
    // 登录用户ID
    this.loginId = null
    // 设备信息缓存（先初始化为空对象，在init中获取）
    this.deviceInfo = {}
    // 页面信息
    this.pageInfo = {}
    // 会话信息
    this.session = {
      id: this.generateSessionId(),
      start_time: Date.now()
    }
    
    // Vue3 响应式数据
    this.currentPage = null
  }
  
  /**
   * 获取平台信息
   * @returns {string} 返回当前运行平台标识
   */
  getPlatform() {
    // #ifdef APP-PLUS
    return 'app'
    // #endif
    
    // #ifdef MP-WEIXIN
    return 'mp-weixin'
    // #endif
    
    // #ifdef MP-ALIPAY
    return 'mp-alipay'
    // #endif
    
    // #ifdef H5
    return 'h5'
    // #endif
    
    // 默认返回unknown（注：实际运行时会被上面的条件编译覆盖）
    // return 'unknown'
  }
  
  /**
   * 初始化SDK
   * @param {Object} config - SDK配置参数
   * @param {string} config.server_url - 数据接收服务器地址
   * @param {boolean} config.show_log - 是否显示日志
   * @param {boolean} config.batch_send - 是否批量发送
   * @param {number} config.batch_size - 批量发送阈值
   * @param {number} config.batch_timeout - 批量发送延迟时间
   * @param {Object} config.auto_track - 自动采集配置
   * @param {Array} config.ignore_pages - 忽略的页面列表
   * @param {Array} config.ignore_auto_track_pages - 忽略自动采集的页面列表
   * @returns {SensorsUniApp} 返回SDK实例（支持链式调用）
   */
  init(config = {}) {
    this.config = { ...this.config, ...config }
    
    // 页面黑名单配置
    this.config.ignore_pages = config.ignore_pages || []
    this.config.ignore_auto_track_pages = config.ignore_auto_track_pages || []
    
    // 初始化设备信息
    this.deviceInfo = this.getDeviceInfo()
    
    // 初始化用户标识
    this.distinctId = this.generateDistinctId()
    
    // 初始化存储
    this.initStorage()
    
    // 恢复缓存数据
    this.restoreCache()
    
    // 恢复登录状态
    const loginId = uni.getStorageSync(this.config.persist_prefix + 'login_id')
    if (loginId) {
      this.loginId = loginId
    }
    
    // 恢复公共属性
    const superProps = uni.getStorageSync(this.config.persist_prefix + 'super_properties')
    if (superProps) {
      this.superProperties = superProps
    }
    
    // 监听应用生命周期
    this.bindAppLifecycle()
    
    // 初始化自动采集
    if (this.config.auto_track) {
      this.initAutoTrack()
    }
    
    this.log('SDK初始化完成', this.config)
    
    return this
  }
  
  /**
   * 跟踪事件
   * @param {string} event - 事件名称
   * @param {Object} properties - 事件属性（自定义属性）
   */
  track(event, properties = {}) {
    if (!event || typeof event !== 'string') {
      this.error('event必须是字符串')
      return
    }
    
    // 检查是否应该忽略当前页面
    if (this.shouldIgnorePage()) {
      this.log('页面被忽略，不发送埋点:', this.getCurrentPagePath())
      return
    }
    
    const data = this.buildTrackData(event, properties)
    this.send(data)
    
    this.log('Track Event:', event, properties)
  }
  
  /**
   * 检查是否应该忽略当前页面
   * @private
   * @returns {boolean} 是否忽略
   */
  shouldIgnorePage() {
    const currentPath = this.getCurrentPagePath()
    return this.config.ignore_pages?.includes(currentPath)
  }
  
  /**
   * 检查是否应该忽略自动采集
   * @private
   * @returns {boolean} 是否忽略自动采集
   */
  shouldIgnoreAutoTrack() {
    const currentPath = this.getCurrentPagePath()
    return this.config.ignore_auto_track_pages?.includes(currentPath)
  }
  
  /**
   * 获取当前页面路径
   * @private
   * @returns {string} 页面路径
   */
  getCurrentPagePath() {
    const pages = getCurrentPages()
    const currentPage = pages[pages.length - 1]
    return currentPage?.route || ''
  }
  
  /**
   * 用户登录
   * @param {string|number} loginId - 登录用户的唯一标识
   * 登录后会发送 $SignUp 事件关联匿名ID和登录ID
   */
  login(loginId) {
    if (!loginId) return
    
    this.loginId = String(loginId)
    uni.setStorageSync(this.config.persist_prefix + 'login_id', this.loginId)
    
    // 发送用户关联事件
    this.track('$SignUp', {
      original_id: this.distinctId
    })
  }
  
  /**
   * 用户登出
   * 清除登录状态，重新生成匿名ID
   */
  logout() {
    this.loginId = null
    uni.removeStorageSync(this.config.persist_prefix + 'login_id')
    this.distinctId = this.generateDistinctId()
  }
  
  /**
   * 设置用户属性
   * @param {Object} properties - 用户属性对象
   * 用于设置用户的固定属性，如性别、年龄等
   */
  profileSet(properties) {
    const data = this.buildProfileData('profile_set', properties)
    this.send(data)
  }
  
  /**
   * 设置公共属性
   * @param {Object} properties - 公共属性对象
   * 设置后的属性会自动添加到每个事件中
   */
  registerApp(properties = {}) {
    this.superProperties = {
      ...this.superProperties,
      ...properties
    }
    uni.setStorageSync(this.config.persist_prefix + 'super_properties', this.superProperties)
  }
  
  /**
   * 构建事件数据
   * @private
   * @param {string} event - 事件名称
   * @param {Object} properties - 事件属性
   * @returns {Object} 完整的事件数据对象
   */
  buildTrackData(event, properties = {}) {
    const timestamp = Date.now()
    const systemInfo = uni.getSystemInfoSync()
    
    // 获取当前页面信息
    const pages = getCurrentPages()
    const currentPage = pages[pages.length - 1] || {}
    
    return {
      type: 'track',
      event,
      time: timestamp,
      distinct_id: this.getDistinctId(),
      properties: {
        // 预置属性
        $lib: 'uniapp',
        $lib_version: '1.0.0',
        $platform: this.config.platform,
        
        // 设备信息
        $screen_width: systemInfo.screenWidth,
        $screen_height: systemInfo.screenHeight,
        $os: systemInfo.platform,
        $os_version: systemInfo.system,
        $model: systemInfo.model,
        $brand: systemInfo.brand,
        $app_version: this.config.app_version || systemInfo.version,
        
        // 网络信息
        $network_type: this.getNetworkType(),
        
        // 会话信息
        $session_id: this.session.id,
        
        // 页面信息
        $url_path: currentPage.route || currentPage.$page?.fullPath || '',
        $url_query: currentPage.options || currentPage.$page?.options || {},
        $title: this.getPageTitle(currentPage),
        $referrer: this.pageInfo.referrer || '',
        
        // 时间相关
        $time: timestamp,
        $timezone_offset: new Date().getTimezoneOffset(),
        
        // 公共属性
        ...this.superProperties,
        
        // 自定义属性
        ...this.formatProperties(properties)
      }
    }
  }
  
  /**
   * 获取页面标题
   * @private
   * @param {Object} page - 页面实例对象
   * @returns {string} 页面标题
   */
  getPageTitle(page) {
    // #ifdef H5
    return document.title
    // #endif
    
    // #ifndef H5
    return page?.$holder?.$vm?.$options?.name || page.route || '未知页面'
    // #endif
  }
  
  /**
   * 获取网络类型
   * @private
   * @returns {string} 网络类型（wifi/2g/3g/4g/5g/unknown）
   */
  getNetworkType() {
    const networkInfo = uni.getNetworkType({
      success: (res) => res.networkType
    })
    return networkInfo || 'unknown'
  }
  
  /**
   * 构建用户属性数据
   * @private
   * @param {string} type - 操作类型（profile_set/profile_set_once等）
   * @param {Object} properties - 用户属性
   * @returns {Object} 完整的用户属性数据对象
   */
  buildProfileData(type, properties = {}) {
    return {
      type,
      time: Date.now(),
      distinct_id: this.getDistinctId(),
      properties: this.formatProperties(properties)
    }
  }
  
  /**
   * 格式化属性
   * @private
   * @param {Object} properties - 原始属性对象
   * @returns {Object} 格式化后的属性对象
   * 处理特殊类型：Date转ISO字符串，过滤null/undefined
   */
  formatProperties(properties) {
    const formatted = {}
    
    for (let key in properties) {
      const value = properties[key]
      
      if (value === null || value === undefined) continue
      
      if (value instanceof Date) {
        formatted[key] = value.toISOString()
      } else if (Array.isArray(value)) {
        formatted[key] = value.filter(v => v !== null && v !== undefined)
      } else {
        formatted[key] = value
      }
    }
    return formatted
  }
  
  /**
   * 发送数据
   * @private
   * @param {Object} data - 要发送的数据
   * 根据配置决定是批量发送还是立即发送
   */
  send(data) {
    if (!this.config.server_url) {
      this.error('server_url未配置')
      return
    }
    
    // 应用过滤器（如果配置了）
    if (this.config.filter && typeof this.config.filter === 'function') {
      if (!this.config.filter(data)) {
        this.log('数据被过滤器拦截:', data)
        return
      }
    }
    
    this.cache.push(data)
    
    if (this.config.batch_send) {
      this.batchSend()
    } else {
      this.directSend([data])
    }
  }
  
  /**
   * 批量发送
   * @private
   * 当缓存数据达到阈值或超时时触发发送
   */
  batchSend() {
    if (this.timer) {
      clearTimeout(this.timer)
    }
    
    if (this.cache.length >= this.config.batch_size) {
      this.flush()
    } else {
      this.timer = setTimeout(() => {
        this.flush()
      }, this.config.batch_timeout)
    }
  }
  
  /**
   * 立即发送所有缓存数据
   * 强制发送缓存中的所有事件数据
   */
  flush() {
    if (this.sending || this.cache.length === 0) return
    
    this.sending = true
    const data = [...this.cache]
    this.cache = []
    
    this.directSend(data).finally(() => {
      this.sending = false
    })
  }
  
  /**
   * 直接发送数据
   * @private
   * @param {Array} data - 要发送的数据数组
   * 实际执行HTTP请求发送数据到服务器
   */
  async directSend(data) {
    try {
      const payload = {
        // data: this.encode(JSON.stringify(data)),
        data: JSON.stringify(data),
        gzip: 0
      }
      
      await uni.request({
        url: this.config.server_url,
        method: 'POST',
        data: payload,
        header: {
          'content-type': 'application/x-www-form-urlencoded'
        },
        timeout: this.config.request_timeout
      })
      
      this.log('数据发送成功', data.length + '条')
    } catch (error) {
      this.error('数据发送失败', error)
      // 失败重新加入缓存
      this.cache.unshift(...data)
      this.saveCache()
    }
  }
  
  /**
   * 数据编码
   * @private
   * @param {string} str - 要编码的字符串
   * @returns {string} 编码后的字符串
   * H5环境使用base64编码，其他环境使用URL编码
   */
  encode(str) {
    // #ifdef H5
    if (typeof btoa !== 'undefined') {
      return btoa(encodeURIComponent(str))
    }
    // #endif
    return encodeURIComponent(str)
  }
  
  /**
   * 初始化自动采集
   * @private
   * 根据配置启用页面浏览、点击、分享等自动采集
   */
  initAutoTrack() {
    const { auto_track } = this.config
    
    if (auto_track.pageView) {
      this.initPageViewTrack()
    }
    
    if (auto_track.mpClick) {
      this.initClickTrack()
    }
    
    if (auto_track.mpShare) {
      this.initShareTrack()
    }
  }
  
  /**
   * 页面浏览自动采集
   * @private
   * 自动采集页面浏览事件（$MPViewScreen）
   */
  initPageViewTrack() {
    // Vue3 全局混入
    const app = getApp()
    if (app && app.$vm && app.$vm.$.appContext) {
      app.$vm.$.appContext.mixins = app.$vm.$.appContext.mixins || []
      app.$vm.$.appContext.mixins.push({
        onShow() {
          // 检查是否应该忽略自动采集
          if (sensors.shouldIgnoreAutoTrack()) {
            return
          }
          
          const pages = getCurrentPages()
          const currentPage = pages[pages.length - 1]
          console.log(currentPage,"currentPage");
          sensors.track('$MPViewScreen', {
            $url_path: currentPage.route,
            $url_query: currentPage.options || {}
          })
        }
      })
    }
  }
  
  /**
   * 点击事件自动采集
   * @private
   * 自动采集用户点击事件
   * 注意：需要在组件中配合实现
   */
  initClickTrack() {
    // 需要在组件中手动实现
    // Vue3 的事件系统需要通过指令或组合式API处理
  }
  
  /**
   * 分享事件自动采集
   * @private
   * 拦截uni.share方法，自动采集分享事件（$MPShare）
   */
  initShareTrack() {
    // 拦截分享方法
    const originalShare = uni.share
    if (originalShare) {
      uni.share = (options) => {
        this.track('$MPShare', {
          share_to: options.provider,
          share_type: options.type,
          share_title: options.title
        })
        return originalShare.call(uni, options)
      }
    }
  }
  
  /**
   * 绑定应用生命周期
   * @private
   * 监听应用启动、退出、错误等生命周期事件
   */
  bindAppLifecycle() {
    // 监听应用进入前台
    uni.onAppShow(() => {
      this.track('$AppStart')
      
      // 更新会话
      const now = Date.now()
      if (now - this.session.start_time > 30 * 60 * 1000) {
        // 超过30分钟，创建新会话
        this.session = {
          id: this.generateSessionId(),
          start_time: now
        }
      }
    })
    
    // 监听应用进入后台
    uni.onAppHide(() => {
      this.track('$AppEnd')
      this.flush()
      this.saveCache()
    })
    
    // 监听页面不存在
    uni.onPageNotFound((res) => {
      this.track('$PageNotFound', {
        path: res.path,
        query: res.query
      })
    })
    
    // 监听错误
    uni.onError((error) => {
      this.track('$AppError', {
        error_message: error
      })
    })
  }
  
  /**
   * 获取设备信息
   * @private
   * @returns {Object} 设备信息对象
   * 包含屏幕尺寸、操作系统、设备型号等信息
   */
  getDeviceInfo() {
    const info = uni.getSystemInfoSync()
    return {
      screen_width: info.screenWidth,
      screen_height: info.screenHeight,
      os: info.platform,
      os_version: info.system,
      model: info.model,
      brand: info.brand,
      language: info.language
    }
  }
  
  /**
   * 获取用户标识
   * @private
   * @returns {string} 用户唯一标识
   * 优先返回登录ID，否则返回匿名ID
   */
  getDistinctId() {
    return this.loginId || this.distinctId
  }
  
  /**
   * 生成唯一标识
   * @private
   * @returns {string} 生成的唯一标识
   * 优先从本地存储读取，不存在则新生成并保存
   */
  generateDistinctId() {
    const stored = uni.getStorageSync(this.config.persist_prefix + 'distinct_id')
    if (stored) return stored
    
    const id = 'sa_' + this.generateUUID()
    uni.setStorageSync(this.config.persist_prefix + 'distinct_id', id)
    return id
  }
  
  /**
   * 生成会话ID
   * @private
   * @returns {string} 会话ID
   * 格式：时间戳_随机字符串
   */
  generateSessionId() {
    return Date.now() + '_' + Math.random().toString(36).substring(2, 11)
  }
  
  /**
   * 生成UUID
   * @private
   * @returns {string} UUID字符串
   * 标准UUID v4格式
   */
  generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0
      const v = c === 'x' ? r : (r & 0x3 | 0x8)
      return v.toString(16)
    })
  }
  
  /**
   * 初始化存储
   * @private
   * UniApp统一使用uni.storage API
   */
  initStorage() {
    // UniApp 统一使用 uni.storage
  }
  
  /**
   * 保存缓存数据到本地存储
   * @private
   * 超过最大缓存数量时只保留最新的数据
   */
  saveCache() {
    if (this.cache.length > this.config.max_cache_size) {
      this.cache = this.cache.slice(-this.config.max_cache_size)
    }
    uni.setStorageSync(this.config.persist_prefix + 'event_cache', this.cache)
  }
  
  /**
   * 从本地存储恢复缓存数据
   * @private
   * 应用启动时恢复未发送的事件数据
   */
  restoreCache() {
    try {
      const cache = uni.getStorageSync(this.config.persist_prefix + 'event_cache')
      if (Array.isArray(cache)) {
        this.cache = cache
        uni.removeStorageSync(this.config.persist_prefix + 'event_cache')
        
        if (this.cache.length > 0) {
          setTimeout(() => this.flush(), 1000)
        }
      }
    } catch (e) {
      this.error('恢复缓存失败', e)
    }
  }
  
  /**
   * 日志输出
   * @private
   * @param {...any} args - 日志参数
   * 仅在 show_log 为 true 时输出
   */
  log(...args) {
    if (this.config.show_log) {
      console.log('[SA]', ...args)
    }
  }
  
  /**
   * 错误日志输出
   * @private
   * @param {...any} args - 错误信息
   * 始终输出错误信息
   */
  error(...args) {
    console.error('[SA Error]', ...args)
  }
}

// 创建单例
const sensors = new SensorsUniApp()

export default sensors