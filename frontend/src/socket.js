import { io } from "socket.io-client";

const API = import.meta.env.VITE_API_URL || "http://localhost:3000";
const socket = io(API, { transports: ['websocket'] });

export { socket, API };
