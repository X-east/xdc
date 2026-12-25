# 量化研究 — 量化专题页面

## 职责

- `index.html`：量化研究入口页。
- `新股新债/`、`双人研究/`：子专题页面与脚本。

## 入口与发布

- 页面为静态页；`app/build_static_site.py` 会把 `量化研究/` 整目录搬运到发布站 `雪球网站/量化研究/`。
- 数据/页面更新后重跑 `python app/build_static_site.py`，并跑 `python app/tests/run_all.py --only static_site_audit` 与 `--only audit_pages` 校验。

## 边界

- `新股新债/gen_sifang.py` 是历史一次性脚本（含本机绝对路径），不在门禁链上；新脚本请用 `app/io_kit.py` 并避免硬编码路径。
- 发布站副本不手改；页面生成物不手改。
