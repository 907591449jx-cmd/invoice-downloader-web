# 电子发票批量下载 Web 版

支持三类发票链接：中石油 zip、石化 95105888、阿里云 OSS 直链。

## 本地运行

```bash
npm start
```

访问 http://localhost:3000

## 实现要点

- 石化 95105888：fetch 页面内嵌 JSON 提取 pdf/xml/ofd 直链，纯前端下载（页面与直链均开放 CORS，但 X-Frame-Options 禁止 iframe）。
- 阿里云 OSS：Bucket 未开放 CORS，通过 /oss/<bucket-host>/<path> 同源反向代理解决。
- 中石油 zip：沿用原有 zip 转换逻辑。
