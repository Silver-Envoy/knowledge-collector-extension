// 配置页面脚本

// 配置管理
class Config {
    static async get(key, defaultValue) {
        const result = await chrome.storage.sync.get(key);
        return result[key] !== undefined ? result[key] : defaultValue;
    }

    static async set(key, value) {
        await chrome.storage.sync.set({ [key]: value });
    }

    static async getAll() {
        return await chrome.storage.sync.get();
    }

    static async setAll(config) {
        await chrome.storage.sync.set(config);
    }

    static getDefaultConfig() {
        return {
            tags: ['技术', '生活', '学习', '工作', '其他'],
            savePath: '知识收集',
            aiApiKey: '',
            aiApiUrl: ''
        };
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

// 加载配置
async function loadConfig() {
    const config = await Config.getAll();
    const defaultConfig = Config.getDefaultConfig();
    
    // 合并配置，使用默认值填充缺失项
    const mergedConfig = { ...defaultConfig, ...config };
    
    // 填充表单
    document.getElementById('ai-api-url').value = mergedConfig.aiApiUrl;
    document.getElementById('ai-api-key').value = mergedConfig.aiApiKey;
    document.getElementById('save-path').value = mergedConfig.savePath;
    
    // 显示标签列表
    renderTagList(mergedConfig.tags);
}

// 渲染标签列表
function renderTagList(tags) {
    const tagList = document.getElementById('tag-list');
    tagList.innerHTML = '';
    
    tags.forEach((tag, index) => {
        const tagElement = document.createElement('div');
        tagElement.className = 'tag-item';
        tagElement.innerHTML = `
            ${tag}
            <span class="tag-remove" data-index="${index}">&times;</span>
        `;
        tagList.appendChild(tagElement);
    });
    
    // 添加删除标签事件监听
    addTagRemoveListeners();
}

// 添加标签删除事件监听
function addTagRemoveListeners() {
    const removeButtons = document.querySelectorAll('.tag-remove');
    removeButtons.forEach(button => {
        button.addEventListener('click', async () => {
            const index = parseInt(button.dataset.index);
            const tags = await Config.get('tags');
            
            // 移除标签
            tags.splice(index, 1);
            
            // 更新配置
            await Config.set('tags', tags);
            
            // 重新渲染
            renderTagList(tags);
            showStatus('标签已删除');
        });
    });
}

// 保存配置
async function saveConfig() {
    try {
        const config = {
            aiApiUrl: document.getElementById('ai-api-url').value,
            aiApiKey: document.getElementById('ai-api-key').value,
            savePath: document.getElementById('save-path').value
        };
        
        // 保存配置
        await Config.setAll(config);
        showStatus('配置已保存');
    } catch (error) {
        console.error('保存配置失败:', error);
        showStatus('保存失败，请重试', 'error');
    }
}

// 恢复默认配置
async function resetConfig() {
    try {
        const defaultConfig = Config.getDefaultConfig();
        await Config.setAll(defaultConfig);
        await loadConfig();
        showStatus('已恢复默认配置');
    } catch (error) {
        console.error('恢复默认配置失败:', error);
        showStatus('恢复失败，请重试', 'error');
    }
}

// 添加标签
async function addTag() {
    const newTagInput = document.getElementById('new-tag');
    const tag = newTagInput.value.trim();
    
    if (!tag) {
        showStatus('请输入标签名称', 'error');
        return;
    }
    
    const tags = await Config.get('tags');
    
    if (tags.includes(tag)) {
        showStatus('标签已存在', 'error');
        return;
    }
    
    // 添加标签
    tags.push(tag);
    await Config.set('tags', tags);
    
    // 重新渲染
    renderTagList(tags);
    
    // 清空输入框
    newTagInput.value = '';
    showStatus('标签已添加');
}

// 初始化事件监听
function initEventListeners() {
    // 保存配置按钮
    document.getElementById('save-btn').addEventListener('click', saveConfig);
    
    // 恢复默认配置按钮
    document.getElementById('reset-btn').addEventListener('click', resetConfig);
    
    // 添加标签按钮
    document.getElementById('add-tag-btn').addEventListener('click', addTag);
    
    // 回车键添加标签
    document.getElementById('new-tag').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            addTag();
        }
    });
}

// 初始化
async function init() {
    await loadConfig();
    initEventListeners();
}

// 页面加载完成后初始化
window.addEventListener('DOMContentLoaded', init);