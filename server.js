const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');

const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

// 初始化数据
if (!fs.existsSync(DATA_FILE)) {
    const defaultData = {
        categories: ['奶茶', '果茶', '糖葫芦', '小食'],
        products: [
            { id: 1, name: '芝士草莓', desc: '新鲜草莓 + 浓郁芝士', price: 18, category: '奶茶', image: '' },
            { id: 2, name: '杨枝甘露', desc: '芒果 + 西柚 + 西米', price: 16, category: '果茶', image: '' },
            { id: 3, name: '糖葫芦', desc: '传统手艺', price: 12, category: '糖葫芦', image: '' },
        ],
        orders: [],
        stats: {
            totalOrders: 0,
            totalRevenue: 0,
            totalProducts: 0
        },
        marqueeText: ''
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2));
}

// 读取数据
const getData = () => JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));

// 保存数据
const saveData = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

// 根据商品名自动获取图片
const getImageByName = (name) => {
    return new Promise((resolve) => {
        const query = encodeURIComponent(name);
        // 使用Unsplash的API（需要key）或者使用picsum随机图
        // 这里使用一个简单的方案：根据名字生成固定seed的图片
        const seed = name.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
        const url = `https://picsum.photos/seed/${seed}/400/400`;
        resolve(url);
    });
};

// 获取跑马灯文案
const getMarqueeText = () => {
    const texts = [
        '王天笑今天也很美！',
        '王天笑是世界上最好看的小仙女~',
        '王天笑笑一笑，十年少！',
        '今日推荐：王天笑同款美味！',
        '王天笑推荐的奶茶超好喝！',
        '王天笑今天也要开心呀~',
        '王天笑加油！你是最棒的！',
        '给王天笑比心心❤',
        '王天笑的笑容比奶茶还甜~',
        '今天也要让王天笑开心呀！'
    ];
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    return texts[dayOfYear % texts.length];
};

// 生成支付宝红包码（模拟）
const generateAlipayQR = (orderId, amount) => {
    // 实际生产需要对接支付宝API
    // 这里生成一个模拟的支付页面URL
    const qrUrl = `https://qr.alipay.com/bx/${orderId}?amount=${amount}`;
    return {
        qrUrl,
        orderId,
        amount,
        expireTime: Date.now() + 15 * 60 * 1000 // 15分钟有效
    };
};

// 路由处理
const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }
    
    const url = req.url.split('?')[0];
    const method = req.method;
    
    // ============ 分类API ============
    if (url === '/api/categories' && method === 'GET') {
        const data = getData();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data.categories));
        return;
    }
    
    if (url === '/api/categories' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            const data = getData();
            const newCat = JSON.parse(body);
            if (!data.categories.includes(newCat.name)) {
                data.categories.push(newCat.name);
                saveData(data);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(data.categories));
        });
        return;
    }
    
    // ============ 获取商品列表 ============
    if (url === '/api/products' && method === 'GET') {
        const getProducts = async () => {
            const data = getData();
            // 自动填充图片
            const productsWithImage = await Promise.all(data.products.map(async (p) => {
                if (!p.image) {
                    p.image = await getImageByName(p.name);
                }
                return p;
            }));
            return productsWithImage;
        };
        getProducts().then(products => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(products));
        });
        return;
    }
    
    // ============ 添加商品（自动搜图）============
    if (url === '/api/products' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            const data = getData();
            const newProduct = JSON.parse(body);
            newProduct.id = Date.now();
            // 自动获取图片
            newProduct.image = await getImageByName(newProduct.name);
            data.products.push(newProduct);
            data.stats.totalProducts = data.products.length;
            saveData(data);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(newProduct));
        });
        return;
    }
    
    // ============ 更新商品 ============
    if (url.startsWith('/api/products/') && method === 'PUT') {
        const id = parseInt(url.split('/').pop());
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            const data = getData();
            const idx = data.products.findIndex(p => p.id === id);
            if (idx !== -1) {
                const updates = JSON.parse(body);
                // 如果更新了名字，重新获取图片
                if (updates.name && updates.name !== data.products[idx].name) {
                    updates.image = await getImageByName(updates.name);
                }
                data.products[idx] = { ...data.products[idx], ...updates };
                saveData(data);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(data.products[idx]));
            } else {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Not found' }));
            }
        });
        return;
    }
    
    // ============ 删除商品 ============
    if (url.startsWith('/api/products/') && method === 'DELETE') {
        const id = parseInt(url.split('/').pop());
        const data = getData();
        data.products = data.products.filter(p => p.id !== id);
        data.stats.totalProducts = data.products.length;
        saveData(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
        return;
    }
    
    // ============ 跑马灯文案 ============
    if (url === '/api/marquee' && method === 'GET') {
        const data = getData();
        const text = data.marqueeText || getMarqueeText();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ text }));
        return;
    }
    
    // ============ 订单API ============
    if (url === '/api/orders' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const data = getData();
            const newOrder = JSON.parse(body);
            newOrder.id = Date.now();
            newOrder.status = 'pending';
            newOrder.payStatus = 'unpaid';
            newOrder.createdAt = new Date().toISOString();
            data.orders.push(newOrder);
            // 更新统计
            data.stats.totalOrders++;
            saveData(data);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(newOrder));
        });
        return;
    }
    
    if (url === '/api/orders' && method === 'GET') {
        const data = getData();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data.orders.reverse()));
        return;
    }
    
    // 支付二维码
    if (url.startsWith('/api/pay/') && method === 'GET') {
        const orderId = url.split('/').pop();
        const qr = generateAlipayQR(orderId, 1);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(qr));
        return;
    }
    
    // 支付回调（模拟）
    if (url === '/api/pay/callback' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const { orderId, status } = JSON.parse(body);
            const data = getData();
            const idx = data.orders.findIndex(o => o.id == orderId);
            if (idx !== -1) {
                data.orders[idx].payStatus = status === 'success' ? 'paid' : 'failed';
                if (status === 'success') {
                    data.stats.totalRevenue += data.orders[idx].total || 1;
                }
                saveData(data);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
        });
        return;
    }
    
    // ============ 统计API ============
    if (url === '/api/stats' && method === 'GET') {
        const data = getData();
        // 实时计算统计
        const stats = {
            totalOrders: data.orders.length,
            totalRevenue: data.orders
                .filter(o => o.payStatus === 'paid')
                .reduce((sum, o) => sum + (o.total || 0), 0),
            totalProducts: data.products.length,
            todayOrders: data.orders.filter(o => {
                const today = new Date().toDateString();
                return new Date(o.createdAt).toDateString() === today;
            }).length,
            todayRevenue: data.orders
                .filter(o => {
                    const today = new Date().toDateString();
                    return new Date(o.createdAt).toDateString() === today && o.payStatus === 'paid';
                })
                .reduce((sum, o) => sum + (o.total || 0), 0),
            topProducts: Object.entries(
                data.orders.flatMap(o => o.items || []).reduce((acc, item) => {
                    acc[item.name] = (acc[item.name] || 0) + item.qty;
                    return acc;
                }, {})
            ).sort((a, b) => b[1] - a[1]).slice(0, 5)
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(stats));
        return;
    }
    
    res.writeHead(404);
    res.end('Not found');
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
