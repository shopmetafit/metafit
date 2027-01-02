const express = require("express");
const router = express.Router();
const Blog = require("../models/Blog");

const escapeXml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

router.get("/", async (req, res) => {
  try {
    const siteUrl = (
      process.env.FRONTEND_URL || "https://mwellnessbazaar.com"
    ).replace(/\/$/, "");

    const blogs = await Blog.find({ status: "published" })
      .sort({ createdAt: -1 })
      .limit(50)
      .select("title slug excerpt authorName featuredImage category createdAt updatedAt")
      .lean();

    const items = blogs
      .map((blog) => {
        const link = `${siteUrl}/blog/${encodeURIComponent(blog.slug || blog._id)}`;
        const pubDate = new Date(blog.createdAt || blog.updatedAt || Date.now()).toUTCString();
        const mediaTag = blog.featuredImage
          ? `\n      <enclosure url="${escapeXml(blog.featuredImage)}" type="image/jpeg" />`
          : "";

        return `    <item>
      <title>${escapeXml(blog.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <description>${escapeXml(blog.excerpt || "")}</description>
      <category>${escapeXml(blog.category || "wellness")}</category>
      <author>${escapeXml(blog.authorName || "M Wellness Bazaar")}</author>
      <pubDate>${pubDate}</pubDate>${mediaTag}
    </item>`;
      })
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>M Wellness Bazaar Blog</title>
    <link>${escapeXml(siteUrl)}/blogs</link>
    <description>Latest wellness, fitness, nutrition, and lifestyle articles from M Wellness Bazaar.</description>
    <language>en-in</language>
    <atom:link href="${escapeXml(siteUrl)}/feed.xml" rel="self" type="application/rss+xml" />
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;

    res.set("Content-Type", "application/rss+xml; charset=utf-8");
    return res.status(200).send(xml);
  } catch (error) {
    console.error("[RSS Feed] Error generating feed.xml:", error);
    return res.status(500).send("Unable to generate RSS feed");
  }
});

module.exports = router;
