-- 1. 账单明细表
CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tx_date TEXT NOT NULL,                 -- 消费日期时间，格式：YYYY-MM-DD HH:MM:SS
    amount REAL NOT NULL,                  -- 金额（正数）
    merchant TEXT NOT NULL,                -- 商户名或商品摘要
    category TEXT NOT NULL,                -- 一级分类：餐饮/居家/交通/购物/医疗/人情/娱乐/其他
    ownership TEXT NOT NULL,               -- 归属：shared(共同支出) / personal(个人支出) / internal(内部转账不计入支出)
    recorder TEXT NOT NULL,                -- 记录人：husband / wife
    payment_method TEXT DEFAULT '未知',     -- 支付方式：微信/支付宝/银行卡/京东/淘宝/现金/未知
    status TEXT DEFAULT 'pending',         -- 复核状态：pending(待确认) / confirmed(已确认) / duplicate_warning(疑似重复)
    dedup_hash TEXT,                       -- 去重指纹：order:<交易单号> 或 fp:<日期|分|商户>
    note TEXT DEFAULT '',                  -- 备注（具体商品名等）
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 索引：加速按月查询、待确认筛选与去重校验
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(tx_date);
CREATE INDEX IF NOT EXISTS idx_dedup_hash ON transactions(dedup_hash);
CREATE INDEX IF NOT EXISTS idx_status ON transactions(status);

-- 2. 商户归属与分类规则表（用于“越用越准”）
CREATE TABLE IF NOT EXISTS merchant_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    keyword TEXT UNIQUE NOT NULL,          -- 商户或商品关键词（如“山姆会员商店”、“盒马鲜生”）
    default_category TEXT NOT NULL,        -- 默认分类
    default_ownership TEXT NOT NULL,       -- 默认归属：shared / personal
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
