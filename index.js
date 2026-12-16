import express from "express";
import redis from "redis";
import mongodb from "mongodb";

const MongoClient = mongodb.MongoClient;

const client = redis.createClient();
await client.connect();

const mongoClient = new MongoClient("mongodb://127.0.0.1:27017");
await mongoClient.connect();

const database = mongoClient.db("tp-redis");
const productsCollection = database.collection("products");

const app = express();

const URL = "https://dummyjson.com/products";

app.get("/", async (req, res) => {
  const cachedData = await client.get("products");

  try {
    if (cachedData) {
      return res.json(JSON.parse(cachedData));
    }

    const response = await fetch(URL);
    if (!response.ok) {
      throw new Error(`DummyJSON returned ${response.status}`);
    }

    const data = await response.json();
    await client.setEx("products", 3600, JSON.stringify(data));
    res.json(data);
  } catch (error) {
    console.error("Failed to fetch products:", error);
    res.status(500).json({ error: "Failed to fetch data" });
  }
});

app.get("/seed/products", async (req, res) => {
  try {
    const response = await fetch(`${URL}?limit=0`);
    if (!response.ok) {
      throw new Error(`DummyJSON returned ${response.status}`);
    }

    const data = await response.json();
    const operations = data.products.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true,
      },
    }));

    const result = operations.length
      ? await productsCollection.bulkWrite(operations, { ordered: false })
      : { upsertedCount: 0 };

    for await (const key of client.scanIterator({
      MATCH: "cache:/products*",
      COUNT: 100,
    })) {
      await client.del(key);
    }

    res.json({
      message: "Products seeded successfully",
      total: data.products.length,
      inserted: result.upsertedCount,
    });
  } catch (error) {
    console.error("Failed to seed products:", error);
    res.status(500).json({ error: "Failed to seed products" });
  }
});

app.get("/products", async (req, res) => {
  const start = performance.now();
  try {
    const rawLimit = req.query.limit;
    const rawSkip = req.query.skip;
    const limit =
      rawLimit === undefined
        ? 10
        : typeof rawLimit === "string" && /^\d+$/.test(rawLimit)
          ? Number(rawLimit)
          : NaN;
    const skip =
      rawSkip === undefined
        ? 0
        : typeof rawSkip === "string" && /^\d+$/.test(rawSkip)
          ? Number(rawSkip)
          : NaN;

    if (limit < 0 || skip < 0) {
      return res.status(400).json({
        error: "limit and skip must be non-negative integers",
      });
    }

    const cacheKey = `cache:${req.originalUrl}`;
    const cachedData = await client.get(cacheKey);

    if (cachedData) {
      return res.json({
        ...JSON.parse(cachedData),
        cache: "HIT",
        duration: `${(performance.now() - start).toFixed(2)} ms`,
      });
    }

    const [products, total] = await Promise.all([
      productsCollection
        .find({}, { projection: { _id: 0 } })
        .sort({ id: 1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      productsCollection.countDocuments(),
    ]);

    const result = { products, total, limit, skip };
    await client.setEx(cacheKey, 3600, JSON.stringify(result));
    res.json({
      ...result,
      cache: "MISS",
      duration: `${(performance.now() - start).toFixed(2)} ms`,
    });
  } catch (error) {
    console.error("Failed to retrieve products:", error);
    res.status(500).json({ error: "Failed to retrieve products" });
  }
});

app.listen(3000);
