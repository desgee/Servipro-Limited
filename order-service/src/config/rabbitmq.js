// Servipro Ltd. — RabbitMQ connection (Order Service)
// The Order Service is a PUBLISHER — it sends messages to the queue.
// The Notification Service is the CONSUMER — it reads those messages.

const amqp = require("amqplib");

let channel = null;
let connection = null;

// Queue name — both publisher and consumer must use the same name
const QUEUE_NAME = "order.events";

async function connect() {
  try {
    const url = process.env.RABBITMQ_URL || "amqp://guest:guest@localhost:5672";
    connection = await amqp.connect(url);
    channel    = await connection.createChannel();

    // Assert the queue — creates it if it doesn't exist
    // durable: true means the queue survives a RabbitMQ restart
    await channel.assertQueue(QUEUE_NAME, { durable: true });

    console.log("✅ RabbitMQ connected — order-service (publisher)");
    return channel;
  } catch (err) {
    console.error("❌ RabbitMQ connection failed:", err.message);
    // Retry after 5 seconds — RabbitMQ may still be starting
    setTimeout(connect, 5000);
  }
}

async function publishMessage(eventType, data) {
  try {
    if (!channel) await connect();

    const message = JSON.stringify({
      eventType,        // e.g. "ORDER_PLACED", "ORDER_CANCELLED"
      data,
      timestamp: new Date().toISOString(),
    });

    // persistent: true ensures message survives a broker restart
    channel.sendToQueue(
      QUEUE_NAME,
      Buffer.from(message),
      { persistent: true }
    );

    console.log(`📤 Published event: ${eventType} — order ${data.orderId}`);
  } catch (err) {
    console.error("❌ Failed to publish message:", err.message);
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

module.exports = { connect, publishMessage, closeConnection, QUEUE_NAME };