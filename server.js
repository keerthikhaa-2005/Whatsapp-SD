const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const app = express();
const server = http.createServer(app);

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "frontend")));

// MongoDB connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

// Message Schema
const messageSchema = new mongoose.Schema({
  from: String,
  to: String,
  text: String,
  time: { type: Date, default: Date.now }
});

const Message = mongoose.model("Message", messageSchema);

// Online users
const onlineUsers = new Set();

// WebSocket connection
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("join", (username) => {
    socket.username = username;
    socket.join(username);
    onlineUsers.add(username);
    io.emit("userList", Array.from(onlineUsers));
    console.log(`${username} joined`);
  });

  // Receive message
  socket.on("sendMessage", async (data) => {
    const message = {
      from: socket.username,
      to: data.to,
      text: data.text,
      time: new Date()
    };
    const msg = new Message(message);
    await msg.save();

    // Send to sender and receiver
    io.to(data.to).emit("receiveMessage", message);
    io.to(socket.username).emit("receiveMessage", message);
  });

  socket.on("disconnect", () => {
    if (socket.username) {
      onlineUsers.delete(socket.username);
      io.emit("userList", Array.from(onlineUsers));
      console.log(`${socket.username} disconnected`);
    }
    console.log("User disconnected:", socket.id);
  });
});

// API to get messages between two users
app.get("/messages/:user1/:user2", async (req, res) => {
  const { user1, user2 } = req.params;
  try {
    const messages = await Message.find({
      $or: [
        { from: user1, to: user2 },
        { from: user2, to: user1 }
      ]
    }).sort({ time: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start server
server.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});
