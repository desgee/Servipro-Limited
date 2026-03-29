// Servipro Ltd. — RabbitMQ connection (Notification Service)
// This service is a CONSUMER — it listens for messages published
// by the Order Service and processes them asynchronously.

const amqp = require("amqplib");

let channel    = null;
let connection = null;

const QUEUE_NAME = "order.events";

async function connect() {
  try {
    const url  = process.env.RABBITMQ_URL || "amqp://guest:guest@localhost:5672";
    connection = await amqp.connect(url);
    channel    = await connection.createChannel();

    // Assert the same queue the Order Service publishes to
    await channel.assertQueue(QUEUE_NAME, { durable: true });

    // prefetch(1) means: only process one message at a time
    // don't give this consumer a second message until it's
    // finished and acknowledged the first
    channel.prefetch(1);

    console.log("✅ RabbitMQ connected — notification-service (consumer)");
    return channel;
  } catch (err) {
    console.error("❌ RabbitMQ connection failed:", err.message);
    setTimeout(connect, 5000);
  }
}

async function startConsuming(handler) {
  try {
    if (!channel) await connect();

    channel.consume(QUEUE_NAME, async (msg) => {
      if (!msg) return;

      try {
        const content = JSON.parse(msg.content.toString());
        console.log(`📥 Received event: ${content.eventType}`);

        await handler(content);

        // Acknowledge the message — remove it from the queue
        channel.ack(msg);
      } catch (err) {
        console.error("❌ Message processing failed:", err.message);
        // Negative acknowledge — requeue the message for retry
        channel.nack(msg, false, true);
      }
    });

    console.log(`👂 Listening on queue: ${QUEUE_NAME}`);
  } catch (err) {
    console.error("❌ Failed to start consuming:", err.message);
  }
}

async function closeConnection() {
  try {
    if (channel)    await channel.close();
    if (connection) await connection.close();
  } catch (err) {
    console.error("RabbitMQ close error:", err.message);
  }
}

module.exports = { connect, startConsuming, closeConnection, QUEUE_NAME };