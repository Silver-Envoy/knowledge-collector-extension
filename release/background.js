// 后台脚本，处理插件的后台逻辑

// 初始化配置
async function initConfig() {
    const config = await chrome.storage.sync.get([
        'tags', 
        'savePath', 
        'aiApiKey', 
        'aiApiUrl'
    ]);

    // 设置默认值，添加n8n标签
    const defaultConfig = {
        tags: ['技术', '生活', '学习', '工作', '其他', 'n8n'],
        savePath: '知识收集',
        aiApiKey: '',
        aiApiUrl: ''
    };

    await chrome.storage.sync.set({
        ...defaultConfig,
        ...config
    });
}

// 创建上下文菜单 - 添加标志位，确保只被调用一次
let contextMenusCreated = false;
function createContextMenus() {
    // 如果已经创建过上下文菜单，直接返回
    if (contextMenusCreated) {
        console.log('上下文菜单已创建，跳过重复创建');
        return;
    }
    
    // 简化上下文菜单创建，只保留核心功能，移除可能导致问题的testDownload菜单项
    try {
        // 先移除所有已存在的上下文菜单项
        chrome.contextMenus.removeAll(() => {
            console.log('已移除所有现有上下文菜单项');
            
            // 只创建核心菜单项，移除测试菜单项
            // 核心菜单项1：收集当前页面
            chrome.contextMenus.create({
                id: 'collectPage',
                title: '收集当前页面',
                contexts: ['page']
            });
            
            // 核心菜单项2：收集选中内容
            chrome.contextMenus.create({
                id: 'collectSelection',
                title: '收集选中内容',
                contexts: ['selection']
            });
            
            console.log('核心上下文菜单项创建完成');
            // 设置标志位，标记上下文菜单已创建
            contextMenusCreated = true;
        });
    } catch (error) {
        console.error('创建上下文菜单时发生异常:', error);
        console.error('异常详情:', error.stack);
    }
}

// 处理上下文菜单点击
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    console.log('上下文菜单点击事件，菜单项ID:', info.menuItemId);
    
    if (info.menuItemId === 'collectPage') {
        // 收集当前页面
        console.log('处理收集当前页面请求');
        chrome.tabs.sendMessage(tab.id, { action: 'collectPage' });
    } else if (info.menuItemId === 'collectSelection') {
        // 收集选中内容
        console.log('处理收集选中内容请求');
        chrome.tabs.sendMessage(tab.id, { 
            action: 'collectSelection',
            selectionText: info.selectionText 
        });
    } else {
        // 忽略未知的菜单项ID，避免处理不存在的testDownload菜单项
        console.log('未知的菜单项ID:', info.menuItemId, '，忽略处理');
    }
});

// 处理来自content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('收到来自content script的消息:', request);
    
    if (request.action === 'convertToMD') {
        // 处理AI转换逻辑
        console.log('处理convertToMD请求');
        sendResponse({ success: true });
        return true;
    } else if (request.action === 'saveMD') {
        // 处理保存MD文件
        console.log('处理saveMD请求');
        saveMDFile(request.content, request.filename, request.tag)
            .then(() => {
                sendResponse({ success: true });
            })
            .catch(error => {
                console.error('保存文件时出错:', error);
                sendResponse({ success: false, error: error.message });
            });
        // 必须返回true，否则sendResponse会在异步操作完成前失效
        return true;
    } else if (request.action === 'openOptionsPage') {
        // 处理打开选项页面的请求
        console.log('处理openOptionsPage请求');
        try {
            chrome.runtime.openOptionsPage();
            sendResponse({ success: true });
        } catch (error) {
            console.error('打开选项页面失败:', error);
            sendResponse({ success: false, error: error.message });
        }
        return true;
    } else {
        // 忽略未知的消息类型
        console.log('未知的消息类型:', request.action, '，忽略处理');
        sendResponse({ success: false, error: '未知的消息类型' });
        return true;
    }
});

// 保存MD文件到本地
async function saveMDFile(content, filename, tag) {
    // 使用Promise包装整个函数，确保正确处理异步操作
    return new Promise((resolve, reject) => {
        try {
            // 获取保存路径配置
            chrome.storage.sync.get('savePath', (config) => {
                try {
                    const savePath = config.savePath || '知识收集';
                    
                    // 生成安全的文件名，不包含标签前缀
                    const safeBaseName = filename.replace(/[\/:*?"<>|]/g, '-');
                    // 将保存路径与标签作为文件夹名，构建完整路径
                    const safeFilename = `${savePath}/${tag}/${safeBaseName}.md`;
                    
                    console.log('=== 开始保存文件 ===');
                    console.log('保存路径:', savePath);
                    console.log('标签:', tag);
                    console.log('文件路径:', safeFilename);
                    console.log('文件内容长度:', content.length, '字符');
                    
                    // 使用Chrome的downloads API保存文件，标签作为文件夹名
                    const downloadOptions = {
                        url: 'data:text/markdown;charset=utf-8,' + encodeURIComponent(content),
                        filename: safeFilename,
                        saveAs: false, // 不弹出保存对话框
                        conflictAction: 'uniquify' // 文件名冲突时自动重命名
                    };
                
                    console.log('调用chrome.downloads.download API');
                
                    // 执行下载
                    chrome.downloads.download(downloadOptions, (downloadId) => {
                        if (chrome.runtime.lastError) {
                            const errorMsg = chrome.runtime.lastError.message;
                            console.error('下载API调用失败:', errorMsg);
                            console.error('详细错误:', chrome.runtime.lastError);
                            reject(new Error(`下载API调用失败: ${errorMsg}`));
                            return;
                        }
                        
                        if (downloadId === undefined) {
                            console.error('下载API返回undefined downloadId');
                            reject(new Error('下载API返回undefined downloadId'));
                            return;
                        }
                        
                        console.log(`下载已开始，下载ID: ${downloadId}`);
                        
                        // 监听下载完成事件
                        const onChangedListener = function(delta) {
                            console.log(`下载状态变化，ID: ${delta.id}, 状态: ${delta.state?.current}, 错误: ${delta.error?.current}`);
                            
                            if (delta.id === downloadId) {
                                if (delta.error) {
                                    const errorMsg = delta.error.current;
                                    console.error('下载过程中出错:', errorMsg);
                                    chrome.downloads.onChanged.removeListener(onChangedListener);
                                    reject(new Error(`下载失败: ${errorMsg}`));
                                } else if (delta.state && delta.state.current === 'complete') {
                                    console.log('文件下载完成，ID:', downloadId);
                                    chrome.downloads.onChanged.removeListener(onChangedListener);
                                    resolve(); // 下载成功，解析Promise
                                } else if (delta.state && delta.state.current === 'interrupted') {
                                    console.error('下载被中断');
                                    chrome.downloads.onChanged.removeListener(onChangedListener);
                                    reject(new Error('下载被中断'));
                                }
                            }
                        };
                        
                        chrome.downloads.onChanged.addListener(onChangedListener);
                    });
                } catch (error) {
                    console.error('保存文件过程中发生异常:', error);
                    console.error('异常详情:', error.stack);
                    reject(new Error(`保存文件异常: ${error.message}`));
                }
            });
        } catch (error) {
            console.error('获取配置过程中发生异常:', error);
            console.error('异常详情:', error.stack);
            reject(new Error(`获取配置异常: ${error.message}`));
        }
    });
}

// 测试chrome.downloads.download API
async function testDownloadAPI() {
    console.log('=== 开始测试chrome.downloads.download API ===');
    
    // 测试1：使用最简单的配置
    console.log('\n=== 测试1：使用最简单的配置 ===');
    const simpleTestContent = `# 简单测试

这是一个简单的测试文件。`;
    
    const simpleOptions = {
        url: 'data:text/plain;charset=utf-8,' + encodeURIComponent(simpleTestContent),
        filename: 'simple-test.txt',
        saveAs: true // 弹出保存对话框，让用户选择保存位置
    };
    
    console.log('简单测试配置:', simpleOptions);
    
    try {
        chrome.downloads.download(simpleOptions, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.error('简单测试失败:', chrome.runtime.lastError);
            } else {
                console.log('简单测试成功，downloadId:', downloadId);
            }
        });
    } catch (error) {
        console.error('简单测试抛出异常:', error);
    }
    
    // 测试2：使用Markdown格式和固定文件名
    console.log('\n=== 测试2：使用Markdown格式 ===');
    const mdTestContent = `# 测试文章标题

这是一篇测试文章。`;
    
    const mdOptions = {
        url: 'data:text/markdown;charset=utf-8,' + encodeURIComponent(mdTestContent),
        filename: 'markdown-test.md',
        saveAs: false
    };
    
    console.log('Markdown测试配置:', mdOptions);
    
    try {
        chrome.downloads.download(mdOptions, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.error('Markdown测试失败:', chrome.runtime.lastError);
            } else {
                console.log('Markdown测试成功，downloadId:', downloadId);
            }
        });
    } catch (error) {
        console.error('Markdown测试抛出异常:', error);
    }
    
    // 测试3：检查downloads API是否可用
    console.log('\n=== 测试3：检查downloads API是否可用 ===');
    if (chrome.downloads) {
        console.log('chrome.downloads API可用');
        console.log('downloads API包含的方法:', Object.keys(chrome.downloads));
    } else {
        console.error('chrome.downloads API不可用！');
    }
    
    console.log('\n=== 测试chrome.downloads.download API结束 ===');
}

// 初始化插件
async function init() {
    console.log('=== 知识收集小助手 Background Script 初始化 ===');
    await initConfig();
    createContextMenus();
    
    console.log('=== 知识收集小助手初始化完成 ===');
    
    // 可选：在扩展初始化时自动运行测试
    // testDownloadAPI();
}

// 插件安装时初始化
chrome.runtime.onInstalled.addListener(() => {
    console.log('=== 知识收集小助手插件安装 ===');
    init();
});

// 插件启动时初始化
chrome.runtime.onStartup.addListener(() => {
    console.log('=== 知识收集小助手插件启动 ===');
    init();
});