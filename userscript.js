// ==UserScript==
// @name         知识收集小助手
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  收集网页内容并转换为MD格式，支持标签分类和自动保存
// @author       You
// @match        <all_urls>
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_download
// @grant        GM_openInTab
// ==/UserScript==

(function() {
    'use strict';

    // 配置管理
    const Config = {
        get: function(key, defaultValue) {
            return GM_getValue(key, defaultValue);
        },
        set: function(key, value) {
            GM_setValue(key, value);
        }
    };

    // 初始化默认配置
    if (!Config.get('tags')) {
        Config.set('tags', ['技术', '生活', '学习', '工作', '其他']);
    }

    if (!Config.get('savePath')) {
        Config.set('savePath', '知识收集');
    }

    if (!Config.get('aiApiKey')) {
        Config.set('aiApiKey', '');
    }

    if (!Config.get('aiApiUrl')) {
        Config.set('aiApiUrl', '');
    }

    // 获取网页标题
    function getPageTitle() {
        return document.title || '未命名文章';
    }

    // 获取网页内容
    function getPageContent() {
        // 尝试使用常见的文章内容选择器
        const selectors = [
            '.article-content',
            '.post-content',
            '.entry-content',
            '#content',
            'main',
            'article'
        ];

        for (const selector of selectors) {
            const element = document.querySelector(selector);
            if (element) {
                return element.innerText;
            }
        }

        // 如果没有找到特定的内容区域，使用body
        return document.body.innerText;
    }

    // 简化文本内容
    function simplifyContent(content) {
        return content
            .replace(/\s+/g, ' ') // 替换多余空白字符
            .trim()
            .substring(0, 1000) + '...'; // 截取前1000字符用于AI处理
    }

    // AI转换为MD格式
    async function convertToMD(content, title) {
        const apiKey = Config.get('aiApiKey');
        const apiUrl = Config.get('aiApiUrl');

        if (!apiKey || !apiUrl) {
            alert('请先在配置中设置AI API密钥和地址');
            return null;
        }

        try {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    prompt: `请将以下文章内容转换为Markdown格式，保持内容的完整性和可读性：\n\n标题：${title}\n\n内容：${simplifyContent(content)}`,
                    max_tokens: 2000
                })
            });

            const data = await response.json();
            return data.choices[0].text.trim();
        } catch (error) {
            console.error('AI转换失败:', error);
            alert('AI转换失败，请检查API配置');
            return null;
        }
    }

    // 保存MD文件
    function saveMDFile(content, title, tag) {
        const savePath = Config.get('savePath');
        let finalSavePath = savePath || '知识收集';
        
        // 处理保存路径，确保它是相对路径
        if (finalSavePath.startsWith('/')) {
            // 分割路径，取最后一个目录
            const pathParts = finalSavePath.split('/');
            finalSavePath = pathParts[pathParts.length - 1] || '知识收集';
        }
        
        // 构建完整的相对路径：保存路径/标签/文件名.md
        const filename = `${finalSavePath}/${tag}/${tag}-${title.replace(/[\\/:*?"<>|]/g, '-')}.md`;
        
        // 创建Blob对象
        const blob = new Blob([content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        
        // 使用GM_download下载文件
        GM_download({
            url: url,
            name: filename,
            saveAs: true
        });
    }

    // 创建插件UI
    function createUI() {
        const container = document.createElement('div');
        container.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            z-index: 9999;
            background: white;
            border: 1px solid #ccc;
            border-radius: 8px;
            padding: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            font-family: Arial, sans-serif;
            font-size: 12px;
        `;

        // 标题
        const title = document.createElement('div');
        title.textContent = '知识收集小助手';
        title.style.cssText = 'font-weight: bold; margin-bottom: 10px; text-align: center;';
        container.appendChild(title);

        // 标签选择
        const tagLabel = document.createElement('div');
        tagLabel.textContent = '选择标签:';
        tagLabel.style.cssText = 'margin-bottom: 5px;';
        container.appendChild(tagLabel);

        const tagSelect = document.createElement('select');
        tagSelect.style.cssText = 'width: 100%; margin-bottom: 10px; padding: 5px;';
        
        // 加载标签
        const tags = Config.get('tags');
        tags.forEach(tag => {
            const option = document.createElement('option');
            option.value = tag;
            option.textContent = tag;
            tagSelect.appendChild(option);
        });
        container.appendChild(tagSelect);

        // 收集按钮
        const collectBtn = document.createElement('button');
        collectBtn.textContent = '收集当前页面';
        collectBtn.style.cssText = 'width: 100%; padding: 8px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer; margin-bottom: 5px;';
        collectBtn.addEventListener('click', async () => {
            const title = getPageTitle();
            const content = getPageContent();
            const tag = tagSelect.value;

            collectBtn.disabled = true;
            collectBtn.textContent = '处理中...';

            try {
                const mdContent = await convertToMD(content, title);
                if (mdContent) {
                    saveMDFile(mdContent, title, tag);
                    alert('收集成功！');
                }
            } catch (error) {
                console.error('收集失败:', error);
                alert('收集失败，请重试');
            } finally {
                collectBtn.disabled = false;
                collectBtn.textContent = '收集当前页面';
            }
        });
        container.appendChild(collectBtn);

        // 配置按钮
        const configBtn = document.createElement('button');
        configBtn.textContent = '配置';
        configBtn.style.cssText = 'width: 100%; padding: 5px; background: #2196F3; color: white; border: none; border-radius: 4px; cursor: pointer;';
        configBtn.addEventListener('click', () => {
            GM_openInTab(chrome.runtime.getURL('options.html'));
        });
        container.appendChild(configBtn);

        document.body.appendChild(container);
    }

    // 页面加载完成后创建UI
    window.addEventListener('load', () => {
        createUI();
    });

})();