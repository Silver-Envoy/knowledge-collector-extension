// 测试文件保存功能的简化版本
// 这个脚本可以直接在浏览器控制台运行，用于测试文件保存功能

// 简化的页面内容提取函数
function getTestContent() {
    return `# 测试文章标题

这是一篇测试文章，用于测试文件保存功能。

## 第一段
这是文章的第一段内容，包含一些文本和一张图片。

![测试图片](https://via.placeholder.com/600x400?text=Test+Image)

## 第二段
这是文章的第二段内容，包含更多的文本。

### 列表测试
- 列表项1
- 列表项2
- 列表项3

### 引用测试
> 这是一段引用内容，用于测试Markdown格式转换。

文章结束，感谢阅读！`;
}

// 简化的文件保存函数
async function testSaveFile() {
    console.log('=== 开始测试文件保存功能 ===');
    
    const title = '测试文章';
    const tag = '测试';
    const content = getTestContent();
    
    console.log('文章标题:', title);
    console.log('标签:', tag);
    console.log('内容:', content);
    
    // 生成安全的文件名
    const safeTitle = title.replace(/[\\/:*?"<>|]/g, '-');
    const filename = `${tag}-${safeTitle}`;
    
    console.log('生成的文件名:', filename);
    
    try {
        console.log('准备发送消息给background.js');
        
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
                console.log('文件保存成功！');
                alert('测试保存成功！');
            } else {
                console.error('文件保存失败:', response.error);
                alert(`测试保存失败: ${response.error}`);
            }
        } else {
            console.error('未收到background.js响应');
            alert('测试保存失败: 未收到响应');
        }
    } catch (error) {
        console.error('发送保存请求时发生错误:', error);
        console.error('错误详情:', error.stack);
        alert(`测试保存失败: ${error.message}`);
    }
    
    console.log('=== 测试文件保存功能结束 ===');
}

// 直接调用测试函数
testSaveFile();