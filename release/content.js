// Content Script，在网页中执行

// 配置管理
class Config {
    static async get(key, defaultValue) {
        try {
            // 检查扩展上下文是否有效
            if (!chrome.runtime?.id) {
                console.error('扩展上下文无效，无法读取配置');
                return defaultValue;
            }
            const result = await chrome.storage.sync.get(key);
            return result[key] !== undefined ? result[key] : defaultValue;
        } catch (error) {
            console.error(`读取配置失败 (${key}):`, error);
            return defaultValue;
        }
    }

    static async set(key, value) {
        try {
            // 检查扩展上下文是否有效
            if (!chrome.runtime?.id) {
                console.error('扩展上下文无效，无法写入配置');
                return false;
            }
            await chrome.storage.sync.set({ [key]: value });
            return true;
        } catch (error) {
            console.error(`写入配置失败 (${key}):`, error);
            return false;
        }
    }
}

// 获取网页标题
function getPageTitle() {
    return document.title || '未命名文章';
}

// 获取网页内容（包含HTML结构，保留图片信息）
function getPageContent() {
    // 尝试使用更多常见的文章内容选择器，提高兼容性
    const selectors = [
        '.article-content',
        '.post-content',
        '.entry-content',
        '#content',
        'main',
        'article',
        '.content',
        '.article-body',
        '.main-content',
        '.post-body',
        '.blog-content',
        '.article-main',
        '#article-content',
        '#main-content',
        '#post-content',
        '.post',
        '.article',
        '.story-content'
    ];

    for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (element) {
            return element.outerHTML; // 返回完整HTML，包含图片信息
        }
    }

    // 如果没有找到特定的内容区域，使用body，但排除脚本和样式标签
    const body = document.body.cloneNode(true);
    const scripts = body.querySelectorAll('script, style, noscript, iframe, object, embed');
    scripts.forEach(script => script.remove());
    return body.outerHTML;
}

// 简化HTML内容，保留图片信息
function simplifyContent(content) {
    // 检查是否为HTML内容
    if (content.startsWith('<')) {
        // 移除多余空白字符但保留HTML结构
        let simplified = content
            .replace(/\s+/g, ' ') // 替换多余空白字符
            .trim();
        
        // 大幅增加HTML内容截取长度，确保完整内容能被AI处理
        // 100000字符足够处理大多数长文章
        if (simplified.length > 100000) {
            simplified = simplified.substring(0, 100000) + '...';
        }
        
        return simplified;
    } else {
        // 普通文本处理，大幅增加截取长度
        return content
            .replace(/\s+/g, ' ') // 替换多余空白字符
            .trim()
            .substring(0, 50000) + '...'; // 截取前50000字符用于AI处理
    }
}

// AI转换为MD格式
async function convertToMD(content, title, url) {
    console.log('=== 开始执行convertToMD函数 ===');
    console.log('步骤1: 收到的URL:', url);
    
    const apiKey = await Config.get('aiApiKey', '');
    let apiUrl = await Config.get('aiApiUrl', '');

    if (!apiKey || !apiUrl) {
        console.error('AI API配置不完整');
        const confirmUseDirect = confirm('AI API配置不完整，是否直接保存原始内容？');
        if (confirmUseDirect) {
            // 直接返回原始内容，添加标题和URL信息
            console.log('用户选择直接保存原始内容');
            return `# ${title}\n\n来源: ${url}\n\n${content}`;
        }
        console.log('用户取消了直接保存，返回null');
        return null;
    }

    try {
        console.log('开始AI转换请求');
        console.log('API密钥:', apiKey.substring(0, 5) + '...' + apiKey.substring(apiKey.length - 5));
        
        // 特殊处理Deepseek API
        // Deepseek API需要具体的端点，而不仅仅是base URL
        const isDeepseekApi = apiUrl.includes('deepseek.com');
        if (isDeepseekApi) {
            // 确保使用正确的Deepseek端点
            const normalizedUrl = apiUrl.replace(/\/$/, ''); // 移除尾部斜杠
            if (normalizedUrl === 'https://api.deepseek.com/v1') {
                // 默认使用chat/completions端点
                apiUrl = 'https://api.deepseek.com/v1/chat/completions';
                console.log('自动调整Deepseek API端点为:', apiUrl);
            } else if (!apiUrl.endsWith('/chat/completions')) {
                // 如果不是正确的端点，自动添加
                apiUrl = normalizedUrl + '/chat/completions';
                console.log('自动添加Deepseek API端点为:', apiUrl);
            }
        }
        
        console.log('最终API地址:', apiUrl);
        
        // 构建请求体
        let requestBody;
        // 使用简单的请求格式，避免中文模板字符串导致的语法错误
        const simpleContent = `标题：${title}\n\n内容：${simplifyContent(content)}`;
        
        if (isDeepseekApi || apiUrl.includes('/chat/completions')) {
            // 聊天模型格式
            requestBody = {
                model: 'deepseek-chat',
                messages: [
                    {
                        role: 'system',
                        content: '你是一个专业的Markdown转换助手，请将提供的文章内容转换为清晰、结构化、排版精美的Markdown格式。'
                    },
                    {
                        role: 'user',
                        content: '请将以下内容转换为Markdown格式：\n\n' + simpleContent
                    }
                ],
                max_tokens: 8000,
                temperature: 0.2
            };
        } else {
            // 旧版补全模型格式
            requestBody = {
                prompt: '请将以下内容转换为Markdown格式：\n\n' + simpleContent,
                max_tokens: 8000,
                temperature: 0.2
            };
        }
        
        console.log('请求体类型:', isDeepseekApi || apiUrl.includes('/chat/completions') ? '聊天模型' : '补全模型');
        
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify(requestBody)
        });
        
        console.log('响应状态:', response.status, response.statusText);
        
        // 检查响应状态码
        if (!response.ok) {
            const errorText = await response.text();
            console.error('API请求失败:', response.status, errorText);
            
            // 询问用户是否直接保存原始内容
            const confirmUseDirect = confirm(`AI API请求失败: ${response.status} ${response.statusText}\n\n是否直接保存原始内容？`);
            if (confirmUseDirect) {
                return `# ${title}\n\n来源: ${url}\n\n${content}`;
            }
            return null;
        }
        
        // 直接读取原始响应文本，不使用response.json()
        const responseText = await response.text();
        console.log('原始响应内容长度:', responseText.length, '字符');
        
        if (!responseText.trim()) {
            console.error('API返回空响应');
            const confirmUseDirect = confirm('AI API返回空响应，是否直接保存原始内容？');
            if (confirmUseDirect) {
                return `# ${title}\n\n来源: ${url}\n\n${content}`;
            }
            return null;
        }
        
        // 尝试解析JSON
        let data;
        try {
            data = JSON.parse(responseText);
            console.log('JSON解析成功');
        } catch (jsonError) {
            console.error('JSON解析失败:', jsonError);
            const confirmUseDirect = confirm(`AI API响应解析失败: ${jsonError.message}\n\n是否直接保存原始内容？`);
            if (confirmUseDirect) {
                return `# ${title}\n\n来源: ${url}\n\n${content}`;
            }
            return null;
        }
        
        // 处理不同AI API的响应格式
        let mdContent = '';
        if (data.choices && data.choices[0]) {
            if (data.choices[0].message?.content) {
                // 聊天模型格式（Deepseek、OpenAI ChatGPT）
                mdContent = data.choices[0].message.content;
                console.log('使用聊天模型响应格式');
            } else if (data.choices[0].text) {
                // 补全模型格式
                mdContent = data.choices[0].text;
                console.log('使用补全模型响应格式');
            }
        } else if (data.result) {
            // 一些国内AI API格式
            mdContent = data.result;
            console.log('使用国内AI API响应格式');
        } else if (data.response) {
            // 其他API格式
            mdContent = data.response;
            console.log('使用其他API响应格式');
        } else {
            // 默认情况
            console.error('未知的AI API响应格式:', data);
            const confirmUseDirect = confirm('AI API响应格式不支持，是否直接保存原始内容？');
            if (confirmUseDirect) {
                return `# ${title}\n\n来源: ${url}\n\n${content}`;
            }
            return null;
        }
        
        if (!mdContent.trim()) {
            console.error('AI生成内容为空');
            const confirmUseDirect = confirm('AI生成内容为空，是否直接保存原始内容？');
            if (confirmUseDirect) {
                return `# ${title}\n\n来源: ${url}\n\n${content}`;
            }
            return null;
        }
        
        console.log('AI转换成功，生成内容长度:', mdContent.length, '字符');
        
        // 组合最终的MD内容，添加标题和URL信息
        const finalMD = `# ${title}\n\n来源: ${url}\n\n${mdContent.trim()}`;
        console.log('步骤2: 生成的最终MD内容包含URL信息');
        
        return finalMD;
    } catch (error) {
        console.error('AI转换失败:', error);
        console.error('错误详情:', error.stack);
        
        // 询问用户是否直接保存原始内容
        const confirmUseDirect = confirm(`AI转换失败: ${error.message}\n\n是否直接保存原始内容？`);
        if (confirmUseDirect) {
            return `# ${title}\n\n来源: ${url}\n\n${content}`;
        }
        return null;
    }
}

// 保存MD文件
async function saveMDFile(content, title, tag) {
    console.log('=== 开始执行saveMDFile函数 ===');
    
    // 生成安全的文件名
    const safeTitle = title.replace(/[\\/:*?"<>|]/g, '-');
    const filename = safeTitle; // 简化文件名，避免重复添加标签
    
    console.log('文件名:', filename);
    console.log('标签:', tag);
    console.log('内容长度:', content.length, '字符');
    
    try {
        console.log('准备发送消息给background.js');
        console.log('消息内容:', {
            action: 'saveMD',
            filename: filename,
            tag: tag,
            contentLength: content.length
        });
        
        // 发送消息给background.js保存文件
        const response = await chrome.runtime.sendMessage({
            action: 'saveMD',
            content: content,
            filename: filename,
            tag: tag
        });
        
        console.log('收到background.js的响应:', response);
        
        if (response) {
            if (response.success) {
                console.log('background.js保存请求处理成功');
            } else {
                console.error('background.js保存请求处理失败:', response.error);
                alert(`保存失败: ${response.error}`);
            }
        } else {
            console.error('background.js未返回响应');
            alert('保存失败: 未收到background.js响应');
        }
    } catch (error) {
        console.error('发送保存请求时发生错误:', error);
        console.error('错误详情:', error.stack);
        alert(`保存失败: ${error.message}`);
    }
    
    console.log('=== saveMDFile函数执行完毕 ===');
}

// 显示标签选择弹窗
async function showTagSelection(callback) {
    let tags = await Config.get('tags', ['技术', '生活', '学习', '工作', '其他', 'n8n']);
    
    // 确保tags是数组
    if (!Array.isArray(tags)) {
        console.error('获取到的标签不是数组，使用默认标签');
        tags = ['技术', '生活', '学习', '工作', '其他', 'n8n'];
    }
    
    // 创建弹窗
    const dialog = document.createElement('div');
    dialog.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: white;
        border: 1px solid #ccc;
        border-radius: 8px;
        padding: 20px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.2);
        z-index: 99999;
        font-family: Arial, sans-serif;
        min-width: 300px;
    `;

    // 标题
    const title = document.createElement('h3');
    title.textContent = '选择文章标签';
    title.style.marginBottom = '15px';
    dialog.appendChild(title);

    // 标签选择
    const tagSelect = document.createElement('select');
    tagSelect.style.cssText = 'width: 100%; margin-bottom: 15px; padding: 8px; border: 1px solid #ddd; border-radius: 4px;';
    
    tags.forEach(tag => {
        const option = document.createElement('option');
        option.value = tag;
        option.textContent = tag;
        tagSelect.appendChild(option);
    });
    dialog.appendChild(tagSelect);

    // 按钮容器
    const btnContainer = document.createElement('div');
    btnContainer.style.cssText = 'display: flex; justify-content: flex-end; gap: 10px;';
    dialog.appendChild(btnContainer);

    // 遮罩层
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.3);
        z-index: 99998;
    `;
    
    // 移除弹窗和遮罩层的通用函数
    const removeDialog = () => {
        try {
            if (dialog.parentNode) {
                document.body.removeChild(dialog);
            }
            if (overlay.parentNode) {
                document.body.removeChild(overlay);
            }
        } catch (error) {
            console.error('移除弹窗时出错:', error);
        }
    };
    
    // 取消按钮
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = '取消';
    cancelBtn.style.cssText = 'padding: 8px 16px; background: #f0f0f0; border: 1px solid #ddd; border-radius: 4px; cursor: pointer;';
    cancelBtn.addEventListener('click', () => {
        console.log('用户点击了取消按钮');
        removeDialog();
        callback(null);
    });
    btnContainer.appendChild(cancelBtn);

    // 确定按钮
    const confirmBtn = document.createElement('button');
    confirmBtn.textContent = '确定';
    confirmBtn.style.cssText = 'padding: 8px 16px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;';
    confirmBtn.addEventListener('click', () => {
        const selectedTag = tagSelect.value;
        console.log('用户点击了确定按钮，选择的标签:', selectedTag);
        removeDialog();
        callback(selectedTag);
    });
    btnContainer.appendChild(confirmBtn);

    overlay.addEventListener('click', () => {
        console.log('用户点击了遮罩层');
        removeDialog();
        callback(null);
    });
    
    // 阻止点击弹窗内容时冒泡到遮罩层
    dialog.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    
    document.body.appendChild(overlay);
    document.body.appendChild(dialog);
    console.log('弹窗已显示，等待用户选择标签');
}

// 收集当前页面
async function collectPage() {
    console.log('=== 开始执行collectPage函数 ===');
    
    const title = getPageTitle();
    console.log('步骤1: 获取到页面标题:', title);
    
    const content = getPageContent();
    console.log('步骤2: 获取到页面内容长度:', content.length, '字符');
    
    // 获取当前页面URL
    const url = window.location.href;
    console.log('步骤3: 获取到页面URL:', url);
    
    // 显示标签选择
    console.log('步骤4: 准备显示标签选择弹窗');
    showTagSelection(async (tag) => {
        if (!tag) {
            console.log('步骤5: 用户取消了标签选择');
            return;
        }
        
        console.log('步骤5: 用户选择的标签:', tag);
        
        try {
            console.log('步骤6: 准备调用convertToMD函数进行AI转换');
            
            // 显示处理中提示
            const processingMsg = document.createElement('div');
            processingMsg.id = 'knowledge-collector-processing';
            processingMsg.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: white;
                border: 1px solid #ccc;
                border-radius: 8px;
                padding: 20px 30px;
                box-shadow: 0 4px 20px rgba(0,0,0,0.2);
                z-index: 99999;
                font-family: Arial, sans-serif;
                font-size: 16px;
                color: #333;
                display: flex;
                align-items: center;
                gap: 10px;
            `;
            
            const spinner = document.createElement('div');
            spinner.style.cssText = `
                border: 3px solid #f3f3f3;
                border-top: 3px solid #4CAF50;
                border-radius: 50%;
                width: 20px;
                height: 20px;
                animation: spin 1s linear infinite;
            `;
            
            const style = document.createElement('style');
            style.textContent = `
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
            `;
            document.head.appendChild(style);
            
            const text = document.createElement('span');
            text.textContent = '正在处理，请稍候...';
            
            processingMsg.appendChild(spinner);
            processingMsg.appendChild(text);
            document.body.appendChild(processingMsg);
            
            try {
                const mdContent = await convertToMD(content, title, url);
                
                if (mdContent) {
                    console.log('步骤7: AI转换成功，生成MD内容长度:', mdContent.length, '字符');
                    
                    console.log('步骤8: 准备调用saveMDFile函数保存文件');
                    await saveMDFile(mdContent, title, tag);
                    
                    console.log('步骤9: 文件保存成功！');
                    alert('收集成功！');
                } else {
                    console.error('步骤7: AI转换返回空内容');
                    alert('收集失败：AI转换返回空内容');
                }
            } finally {
                // 移除处理中提示
                if (processingMsg.parentNode) {
                    document.body.removeChild(processingMsg);
                }
                if (style.parentNode) {
                    document.head.removeChild(style);
                }
            }
        } catch (error) {
            console.error('收集过程中发生异常:', error);
            console.error('错误详情:', error.stack);
            alert(`收集失败: ${error.message}`);
        }
    });
}

// 收集选中内容
async function collectSelection(selectionText) {
    console.log('=== 开始执行collectSelection函数 ===');
    
    const title = getPageTitle() + '-选段';
    console.log('步骤1: 生成选中内容标题:', title);
    
    const content = selectionText;
    console.log('步骤2: 获取到选中内容长度:', content.length, '字符');
    
    // 获取当前页面URL
    const url = window.location.href;
    console.log('步骤3: 获取到页面URL:', url);
    
    // 显示标签选择
    console.log('步骤4: 准备显示标签选择弹窗');
    showTagSelection(async (tag) => {
        if (!tag) {
            console.log('步骤5: 用户取消了标签选择');
            return;
        }
        
        console.log('步骤5: 用户选择的标签:', tag);
        
        try {
            console.log('步骤6: 准备调用convertToMD函数进行AI转换');
            
            // 显示处理中提示
            const processingMsg = document.createElement('div');
            processingMsg.id = 'knowledge-collector-processing';
            processingMsg.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: white;
                border: 1px solid #ccc;
                border-radius: 8px;
                padding: 20px 30px;
                box-shadow: 0 4px 20px rgba(0,0,0,0.2);
                z-index: 99999;
                font-family: Arial, sans-serif;
                font-size: 16px;
                color: #333;
                display: flex;
                align-items: center;
                gap: 10px;
            `;
            
            const spinner = document.createElement('div');
            spinner.style.cssText = `
                border: 3px solid #f3f3f3;
                border-top: 3px solid #4CAF50;
                border-radius: 50%;
                width: 20px;
                height: 20px;
                animation: spin 1s linear infinite;
            `;
            
            const style = document.createElement('style');
            style.textContent = `
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
            `;
            document.head.appendChild(style);
            
            const text = document.createElement('span');
            text.textContent = '正在处理，请稍候...';
            
            processingMsg.appendChild(spinner);
            processingMsg.appendChild(text);
            document.body.appendChild(processingMsg);
            
            try {
                const mdContent = await convertToMD(content, title, url);
                
                if (mdContent) {
                    console.log('步骤7: AI转换成功，生成MD内容长度:', mdContent.length, '字符');
                    
                    console.log('步骤8: 准备调用saveMDFile函数保存文件');
                    await saveMDFile(mdContent, title, tag);
                    
                    console.log('步骤9: 文件保存成功！');
                    alert('收集成功！');
                } else {
                    console.error('步骤7: AI转换返回空内容');
                    alert('收集失败：AI转换返回空内容');
                }
            } finally {
                // 移除处理中提示
                if (processingMsg.parentNode) {
                    document.body.removeChild(processingMsg);
                }
                if (style.parentNode) {
                    document.head.removeChild(style);
                }
            }
        } catch (error) {
            console.error('收集过程中发生异常:', error);
            console.error('错误详情:', error.stack);
            alert(`收集失败: ${error.message}`);
        }
    });
}

// 监听来自background.js的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'collectPage') {
        collectPage();
        sendResponse({ success: true });
    } else if (request.action === 'collectSelection') {
        collectSelection(request.selectionText);
        sendResponse({ success: true });
    }
});

// 创建扩展UI面板
function createExtensionUI() {
    console.log('=== 开始创建扩展UI面板 ===');
    
    // 检查是否已经存在UI
    if (document.getElementById('knowledge-collector-ui')) {
        console.log('UI已存在，跳过创建');
        return;
    }
    console.log('UI不存在，开始创建');

    const container = document.createElement('div');
    container.id = 'knowledge-collector-ui';
    container.style.cssText = `
        position: fixed;
        top: 10px;
        right: 10px;
        z-index: 9999;
        background: white;
        border: 1px solid #ccc;
        border-radius: 8px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        font-family: Arial, sans-serif;
        font-size: 12px;
        transition: all 0.3s ease;
        width: 250px;
    `;
    console.log('创建容器元素');

    // 标题栏
    const titleBar = document.createElement('div');
    titleBar.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 10px;
        background: #f5f5f5;
        border-radius: 8px 8px 0 0;
        border-bottom: 1px solid #eee;
        cursor: move;
    `;
    container.appendChild(titleBar);
    console.log('创建标题栏');

    // 标题文本
    const title = document.createElement('div');
    title.textContent = '知识收集小助手';
    title.style.cssText = 'font-weight: bold; flex: 1; text-align: center;';
    titleBar.appendChild(title);
    console.log('添加标题文本');

    // 最小化/还原按钮
    const toggleBtn = document.createElement('button');
    toggleBtn.innerHTML = '−'; // 最小化图标
    toggleBtn.style.cssText = `
        width: 20px;
        height: 20px;
        background: #ddd;
        border: none;
        border-radius: 50%;
        cursor: pointer;
        font-size: 14px;
        line-height: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        margin: 0;
    `;
    titleBar.appendChild(toggleBtn);
    console.log('添加最小化/还原按钮');

    // 内容区域
    const contentArea = document.createElement('div');
    contentArea.id = 'knowledge-collector-content';
    contentArea.style.cssText = `
        padding: 10px;
        transition: all 0.3s ease;
    `;
    container.appendChild(contentArea);
    console.log('创建内容区域');

    // 标签选择
    const tagLabel = document.createElement('div');
    tagLabel.textContent = '选择标签:';
    tagLabel.style.cssText = 'margin-bottom: 5px;';
    contentArea.appendChild(tagLabel);
    console.log('添加标签选择');

    const tagSelect = document.createElement('select');
    tagSelect.id = 'knowledge-collector-tag';
    tagSelect.style.cssText = 'width: 100%; margin-bottom: 10px; padding: 5px;';
    contentArea.appendChild(tagSelect);
    console.log('创建标签选择器');

    // 加载标签
    console.log('准备加载标签列表');
    Config.get('tags', ['技术', '生活', '学习', '工作', '其他', 'n8n']).then(tags => {
        console.log('获取到标签列表:', tags);
        tagSelect.innerHTML = '';
        
        // 确保tags是数组
        const safeTags = Array.isArray(tags) ? tags : ['技术', '生活', '学习', '工作', '其他', 'n8n'];
        
        safeTags.forEach(tag => {
            const option = document.createElement('option');
            option.value = tag;
            option.textContent = tag;
            tagSelect.appendChild(option);
            console.log('添加标签选项:', tag);
        });
    }).catch(error => {
        console.error('加载标签失败:', error);
        // 使用默认标签
        const defaultTags = ['技术', '生活', '学习', '工作', '其他', 'n8n'];
        tagSelect.innerHTML = '';
        defaultTags.forEach(tag => {
            const option = document.createElement('option');
            option.value = tag;
            option.textContent = tag;
            tagSelect.appendChild(option);
        });
    });

    // 收集按钮
    const collectBtn = document.createElement('button');
    collectBtn.textContent = '收集当前页面';
    collectBtn.style.cssText = 'width: 100%; padding: 8px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer; margin-bottom: 5px;';
    collectBtn.addEventListener('click', collectPage);
    contentArea.appendChild(collectBtn);
    console.log('添加收集按钮');
    
    // 测试保存按钮
    const testSaveBtn = document.createElement('button');
    testSaveBtn.textContent = '测试保存';
    testSaveBtn.style.cssText = 'width: 100%; padding: 8px; background: #2196F3; color: white; border: none; border-radius: 4px; cursor: pointer; margin-bottom: 5px;';
    testSaveBtn.addEventListener('click', async () => {
        console.log('=== 开始测试保存功能 ===');
        
        // 直接测试保存功能，不调用AI
        const title = '测试保存';
        const tag = '测试';
        const testContent = `# 测试文章标题

这是一篇测试文章，用于测试文件保存功能。

## 第一段
这是文章的第一段内容。

## 第二段
这是文章的第二段内容，包含一张图片。

![测试图片](https://via.placeholder.com/600x400?text=Test+Image)

文章结束，感谢阅读！`;
        
        try {
            console.log('准备调用saveMDFile函数');
            await saveMDFile(testContent, title, tag);
            console.log('测试保存成功！');
            alert('测试保存成功！');
        } catch (error) {
            console.error('测试保存失败:', error);
            alert(`测试保存失败: ${error.message}`);
        }
    });
    contentArea.appendChild(testSaveBtn);
    console.log('添加测试保存按钮');

    // 配置按钮
    const configBtn = document.createElement('button');
    configBtn.textContent = '配置';
    configBtn.style.cssText = 'width: 100%; padding: 5px; background: #9C27B0; color: white; border: none; border-radius: 4px; cursor: pointer;';
    configBtn.addEventListener('click', () => {
        try {
            // 检查是否支持直接调用openOptionsPage
            if (chrome.runtime.openOptionsPage) {
                chrome.runtime.openOptionsPage();
            } else {
                // 否则使用message passing与background通信
                chrome.runtime.sendMessage({ action: 'openOptionsPage' });
            }
        } catch (error) {
            console.error('打开配置页面失败:', error);
            alert('打开配置页面失败，请右键点击扩展图标打开选项');
        }
    });
    contentArea.appendChild(configBtn);
    console.log('添加配置按钮');

    // 最小化/还原功能
    let isMinimized = false;
    toggleBtn.addEventListener('click', () => {
        isMinimized = !isMinimized;
        if (isMinimized) {
            // 最小化
            contentArea.style.display = 'none';
            container.style.width = 'auto';
            container.style.borderRadius = '8px';
            toggleBtn.innerHTML = '+';
            console.log('UI已最小化');
        } else {
            // 还原
            contentArea.style.display = 'block';
            container.style.width = '250px';
            toggleBtn.innerHTML = '−';
            console.log('UI已还原');
        }
    });
    console.log('添加最小化/还原功能');

    // 添加拖拽功能
    let isDragging = false;
    let startX, startY, startLeft, startTop;

    titleBar.addEventListener('mousedown', (e) => {
        isDragging = true;
        // 记录初始位置
        startX = e.clientX;
        startY = e.clientY;
        startLeft = container.offsetLeft;
        startTop = container.offsetTop;
        
        // 添加全局鼠标事件监听
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        
        console.log('开始拖拽');
    });

    function onMouseMove(e) {
        if (!isDragging) return;
        
        // 计算位移
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        
        // 更新容器位置
        container.style.left = `${startLeft + deltaX}px`;
        container.style.top = `${startTop + deltaY}px`;
    }

    function onMouseUp() {
        isDragging = false;
        // 移除全局鼠标事件监听
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        
        console.log('结束拖拽');
    }
    console.log('添加拖拽功能');

    document.body.appendChild(container);
    console.log('UI创建完成，已添加到页面');
}

// 初始化
console.log('=== 知识收集小助手 Content Script 初始化 ===');
createExtensionUI();

// 监听配置变化
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync') {
        if (changes.tags) {
            // 更新标签选择器
            const tagSelect = document.getElementById('knowledge-collector-tag');
            if (tagSelect) {
                tagSelect.innerHTML = '';
                changes.tags.newValue.forEach(tag => {
                    const option = document.createElement('option');
                    option.value = tag;
                    option.textContent = tag;
                    tagSelect.appendChild(option);
                    console.log('更新标签选项:', tag);
                });
            }
        }
    }
});