// Popup脚本，处理弹出窗口的交互逻辑

// 配置管理
class Config {
    static async get(key, defaultValue) {
        const result = await chrome.storage.sync.get(key);
        return result[key] !== undefined ? result[key] : defaultValue;
    }

    static async set(key, value) {
        await chrome.storage.sync.set({ [key]: value });
    }
}

// 显示状态信息
function showStatus(message, type = 'success') {
    const statusElement = document.getElementById('status');
    statusElement.textContent = message;
    statusElement.className = `status ${type}`;
    statusElement.style.display = 'block';

    // 3秒后隐藏
    setTimeout(() => {
        statusElement.style.display = 'none';
    }, 3000);
}

// 加载标签列表
async function loadTags() {
    const tags = await Config.get('tags');
    const tagSelect = document.getElementById('tag-select');
    
    // 清空现有选项
    tagSelect.innerHTML = '';
    
    // 添加标签选项
    tags.forEach(tag => {
        const option = document.createElement('option');
        option.value = tag;
        option.textContent = tag;
        tagSelect.appendChild(option);
    });
}

// 获取当前标签
function getCurrentTag() {
    return document.getElementById('tag-select').value;
}

// 收集当前页面
async function collectPage() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        // 发送消息给content script
        chrome.tabs.sendMessage(tab.id, { action: 'collectPage' });
        showStatus('正在收集页面内容...');
    } catch (error) {
        console.error('收集页面失败:', error);
        showStatus('收集失败，请重试', 'error');
    }
}

// 收集选中内容
async function collectSelection() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        // 执行脚本获取选中内容
        const result = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            function: () => window.getSelection().toString()
        });
        
        const selectionText = result[0].result;
        if (!selectionText.trim()) {
            showStatus('请先选择要收集的内容', 'error');
            return;
        }
        
        // 发送消息给content script
        chrome.tabs.sendMessage(tab.id, { 
            action: 'collectSelection',
            selectionText: selectionText 
        });
        showStatus('正在收集选中内容...');
    } catch (error) {
        console.error('收集选中内容失败:', error);
        showStatus('收集失败，请重试', 'error');
    }
}

// 打开配置选项页面
function openOptionsPage() {
    chrome.runtime.openOptionsPage();
}

// 测试文件保存功能
async function testSaveFile() {
    try {
        showStatus('正在测试文件保存...');
        
        // 发送消息给background.js，调用testDownloadAPI函数
        const response = await chrome.runtime.sendMessage({
            action: 'testDownload'
        });
        
        if (response && response.success) {
            showStatus('文件保存测试已开始，请查看浏览器下载目录和控制台日志');
        } else {
            showStatus('测试请求发送成功，但未收到确认响应', 'error');
        }
    } catch (error) {
        console.error('测试文件保存失败:', error);
        showStatus(`测试失败: ${error.message}`, 'error');
    }
}

// 打开background.js控制台
function openConsole() {
    try {
        // 打开background页面的开发者工具
        chrome.runtime.openOptionsPage();
        showStatus('已打开配置页面，您可以从扩展管理页面查看background控制台');
    } catch (error) {
        console.error('打开控制台失败:', error);
        showStatus(`打开控制台失败: ${error.message}`, 'error');
    }
}

// 初始化事件监听
function initEventListeners() {
    // 收集当前页面按钮
    document.getElementById('collect-page-btn')
        .addEventListener('click', collectPage);
    
    // 收集选中内容按钮
    document.getElementById('collect-selection-btn')
        .addEventListener('click', collectSelection);
    
    // 配置选项按钮
    document.getElementById('open-options-btn')
        .addEventListener('click', openOptionsPage);
    
    // 测试文件保存按钮
    const testSaveBtn = document.getElementById('test-save-btn');
    if (testSaveBtn) {
        testSaveBtn.addEventListener('click', testSaveFile);
    }
    
    // 打开控制台按钮
    const openConsoleBtn = document.getElementById('open-console-btn');
    if (openConsoleBtn) {
        openConsoleBtn.addEventListener('click', openConsole);
    }
}

// 初始化
async function init() {
    await loadTags();
    initEventListeners();
}

// 页面加载完成后初始化
window.addEventListener('DOMContentLoaded', init);

// 监听配置变化
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.tags) {
        // 重新加载标签
        loadTags();
    }
});