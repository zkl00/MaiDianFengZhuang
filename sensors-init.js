import sensors from './sensors-sdk'

export function initSensors(app) {
    // 页面ID映射
const PAGE_IDS = {
    'pages/index/index': '1001', // 首页
    'pages/search-page/search-page': '1002', // 搜索
    'package-prod/pages/search-prod-show/search-prod-show': '1003', // 搜索商品列表页
    'pages/user/user': '1004', // 个人中心
    'package-prod/pages/prod/prod': '1005', // 商品详情页
    'package-prod/pages/submit-order/submit-order': '1006', // 提交订单
    'pages/pay-way/pay-way': '1007', // 收银台
    'package-user/pages/prod-classify/prod-classify': '1008', // 新品推荐
    'package-shop/pages/shop-prods/shop-prods': '1021', // 店铺主页
    'package-shop/pages/shop-category/shop-category': '1022', // 店铺商品分类页
    'package-shop/pages/shop-search/shop-search': '1023', // 店铺搜索
    'package-shop/pages/shop-search-result/shop-search-result': '1024', // 店铺搜索商品列表页
    'package-im/pages/index/chat-box': '1026',//聊天详情
    'package-im/pages/index/chat': '1025', //聊天页面
    'package-member-integral/pages/member-index/member-index': '1009',//任务中心
    'package-member-integral/pages/integral-index/integral-index': '1019',//积分详情
    'package-distribution/pages/promotion-prod/promotion-prod': '1011',//分销中心
    'pages/zero/index': '1012',//0元购 主页
    'package-zero-buy/pages/zero-buy-details/zero-buy-details': '1014',//0元购产品
    'package-zero-buy/pages/zero-buy/zero-buy': '1013',// 0元购详情
    'package-activities/pages/coupon-center/coupon-center': '1028',//优惠卷
    'package-prod/pages/prod-comm/prod-comm': '1027',//商品评论
    'package-user/pages/order-list/order-list': '1029',//订单列表
    'package-refund/pages/apply-refund/apply-refund': '1030',//申请售后
    'package-user/pages/ProductReviewSection/ProductReviewSection': '1031',//商品评论全部
    'package-user/pages/delivery-address/delivery-address': '1017',//地址管理
    'package-user/pages/delivery-address/delivery-address': '1018',//新增地址
    'package-user/pages/user-login/user-login': '1032',//登录
    'package-user/pages/logout/logout': '1033',//退出登录
    'package-user/pages/order-detail/order-detail': '1034',//订单详情
    'package-activities/pages/snap-up-list/snap-up-list': '1016',//秒杀列表
  }
    // 初始化神策SDK
    sensors.init({
        server_url: 'http://192.168.3.35:9301',
        show_log: true,//是否显示调试日志
        app_version: '1.0.0',
        auto_track: {
            pageView: true,//是否自动采集页面浏览
            mpClick: true,//是否自动采集点击事件
            mpShare: true//是否自动采集分享事件
        },
        ignore_pages: [],//完全忽略埋点页面
        ignore_auto_track_pages: [],// 仅忽略自动采集的页面（手动埋点仍然生效）
        // 自定义属性过滤（返回false则不发送）
        filter: (data) => {
            // 过滤掉测试事件
            if (data.event && data.event.startsWith('test_')) {
                return false
            }
            // 过滤掉特定用户的数据（例如内部测试账号）
            const testUserIds = []
            if (testUserIds.includes(data.distinct_id)) {
                return false
            }

            return true
        }
    })
    // 设置公共属性
    sensors.registerApp({
        platform: sensors.config.platform,//当前运行平台
        channel: getChannel(),//渠道
        environment: process.env.NODE_ENV//环境
    })
    // 全局混入 - 补充自动页面追踪（记录停留时长）
    app.mixin({
        onShow() {
            // 记录页面显示时间（用于计算停留时长）
            this._pageShowTime = Date.now()
            
            // 始终发送自定义的 PageView 事件，用于记录页面进入
            // 注意：这与 SDK 的自动采集 $MPViewScreen 是不同的事件
            const pages = getCurrentPages()
            const currentPage = pages[pages.length - 1]
            
            // 发送页面进入事件，带上页面ID映射
            sensors.track('PageEnter', {
                page_path: currentPage?.route || '',
                page_title: this.$options?.name || currentPage?.route || '',
                page_query: currentPage?.options || {},
                page_id: PAGE_IDS[currentPage?.route] || '',
                timestamp: this._pageShowTime
            })
        },

        onHide() {
            // 页面隐藏时记录停留时长
            if (this._pageShowTime) {
                const duration = Date.now() - this._pageShowTime
                const pages = getCurrentPages()
                const currentPage = pages[pages.length - 1]
                sensors.track('PageLeave', {
                    page_path: currentPage?.route || '',
                    page_id: PAGE_IDS[currentPage?.route] || '',
                    duration: Math.round(duration / 1000), // 秒
                    timestamp: Date.now()
                })
            }
        },

        onUnload() {
            // 页面卸载时也记录停留时长
            if (this._pageShowTime) {
                const duration = Date.now() - this._pageShowTime
                const pages = getCurrentPages()
                const currentPage = pages[pages.length - 1]
                sensors.track('PageUnload', {
                    page_path: currentPage?.route || '',
                    page_id: PAGE_IDS[currentPage?.route] || '',
                    duration: Math.round(duration / 1000), // 秒
                    timestamp: Date.now()
                })
            }
        }
    })
}

// 获取渠道信息
function getChannel() {
    // #ifdef MP-WEIXIN
    return 'wechat'
    // #endif
  
    // #ifdef MP-ALIPAY
    return 'alipay'
    // #endif
  
    // #ifdef APP-PLUS
    return 'app'
    // #endif
  
    // #ifdef H5
    return 'h5'
    // #endif
  }