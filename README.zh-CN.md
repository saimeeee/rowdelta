# RowDelta

用订单号、SKU 或多列组合键核对两次导出的 CSV。可以查看新增和移除的记录、逐字段核对修改前后的值，也可以定位重复编号所在的源文件行。浏览器与命令行共用同一个比对引擎。

[打开在线工具](https://saimeeee.github.io/rowdelta/) · [下载离线 ZIP](https://github.com/saimeeee/rowdelta/releases/latest/download/rowdelta.zip) · [English](README.md)

![RowDelta 使用 SKU 核对两份库存表，展示状态统计和字段差异](docs/workspace.png)

## 核对每周或每月的导出表

1. 使用现代浏览器打开工具。需要完全离线使用时，解压 ZIP，直接打开其中的 `rowdelta/index.html`。
2. 页面预载一组库存数据。点 **Reset** 清空工作区，分别选择或拖入旧表与新表。两份文件可各自指定分隔符。
3. 选择两份表共有的标识列。单列无法唯一标识一条记录时，可组合多列，例如门店号和 SKU。对于每次导出都会变化的 `exported_at` 等字段，可设置忽略。
4. 展开记录查看旧值和新值。用状态计数、搜索框和 **All records** 筛选。使用 **Export report** 导出 JSON 或 CSV，浏览器导出包含完整结果，包括当前筛选之外的记录。

库存示例中有 2 条新增、1 条移除、3 条修改和 6 条未变记录。SKU `00124` 的库存量从 `17` 降到 `0`，状态由 `Active` 变为 `Backordered`。调整原表行序或列序不会影响匹配。

## 命令行

需要 Node.js 18 或更高版本，可直接运行，无需安装依赖。

```sh
node cli.js examples/inventory-before.csv examples/inventory-after.csv --key sku
node cli.js examples/audit-before.csv examples/audit-after.csv --key id --format json --output audit.json
node cli.js last-week.tsv this-week.csv --key store_id --key sku --ignore exported_at --changes-only --format csv --output changes.csv
```

| 参数 | 用法 |
| --- | --- |
| `--key 列名` | 必填。多次指定可组成复合键。 |
| `--ignore 列名` | 可多次指定。跳过所列的非键字段及其结构变化。列名须至少存在于一份表。 |
| `--before-delimiter 类型`、`--after-delimiter 类型` | 旧表与新表分别选择 `auto`、`comma`、`tab`、`semicolon` 或 `pipe`。 |
| `--format summary\|json\|csv` | 默认输出摘要，也可生成 JSON 或 CSV。 |
| `--output 文件` | 新建 UTF-8 文件。路径已存在时会报错。省略时写入标准输出。 |
| `--changes-only` | JSON/CSV 省略未变记录。JSON 仍保留全表统计。 |
| `--check` | 数据或列结构变化、键冲突时退出码为 1。完全一致时为 0，输入或读写错误时为 2。省略此参数时，比对成功即返回 0。 |

## 空字符串、新增列与重复键

运行上面第二条命令可核对[旧样表](examples/audit-before.csv)和[新样表](examples/audit-after.csv)。

| ID | 旧表 | 新表 | 结果 |
| --- | --- | --- | --- |
| `001` | 数量 `8`，没有 `note` 列 | 数量 `9`，备注为空 | 两项变化。JSON 分别保存为 `"8" → "9"` 和 `null → ""`。 |
| `1` | 数量 `11`，没有 `note` 列 | 数量 `11`，备注为空 | 与 `001` 分开匹配。新增的空备注也计为变化。 |
| `004` | 第 4、5 行各有一条 | 第 4 行一条 | 报告一组重复键冲突，保留三条源记录。 |
| 空 | 第 6 行一条 | 第 5 行一条 | 报告一组空键冲突，两条记录均保留并分侧展示。 |

键与字段值按原始字符串匹配。前导零、大小写、两端空格、小数位数均会保留。复合键中的任一部分为空或仅含空白时，整组进入冲突列表。修改标识会产生一条移除与一条新增。冲突数按键分组计算，同组每条来源记录均可查看。行号从 1 开始，表示记录在源文件中的物理起始行，包含表头。

增删列会记入结构摘要，也会逐行显示，包括“原列不存在，后来新增空单元格”的情况。忽略列不参与字段比对和结构统计，CSV 报告会跳过这些列，JSON 的源行详情仍保留它们的原值。

## 报告与输入范围

- **JSON** 保存键、忽略列、文件名、表头、结构变化、统计和分组源行。字段差异中的 `null` 表示原表中不存在该列，`""` 表示该列存在且单元格为空。需要无损保存长编号或准确小数文本时，请使用 JSON。
- **CSV** 用于逐字段复核。修改记录按变更字段展开。新增、移除、未变记录按所有参与比较的字段展开。冲突的每条源行会单独输出并标出所属一侧。存在标记可区分缺失与空值。可能被表格程序解释为公式的内容会加单引号前缀。表格软件打开 CSV 时仍可能自动转换数字。两份文件都只有表头时，可用 JSON 或命令行摘要查看结构差异。
- 输入为 UTF-8，支持 BOM、逗号、制表符、分号、竖线、引号内换行、双引号转义以及 CR、LF、CRLF 换行。分隔符从首个非空表头记录推断，有歧义时可手动选择。
- 表头字段名必须非空且唯一，每行字段数须与表头一致。独立空白行会被跳过，引号包围的空字段会保留。支持只有表头的空快照。
- 文件在内存中处理，浏览器无需上传，也不跨会话保存导入的数据。适用于可装入可用内存的表格。Excel 和 Google 表格请先导出为 UTF-8 CSV。

## 开发

直接打开 `index.html` 即可调试网页。运行 `node --test` 检查共用引擎、样例和命令行。使用 Python 3 执行 `python scripts/package.py` 生成离线 ZIP，可在命令末尾传入输出路径。

[MIT 许可证](LICENSE)
