/**

 * Chat Socket Handler (Phase 14.7)

 *

 * Real-time messaging via Socket.IO with JWT auth, typing, online status, read receipts.

 */

const jwt = require('jsonwebtoken');

const chatService = require('./chat-service');

const { assertJwtSessionValid } = require('../modules/auth/session-revocation');

const SOCKET_SESSION_RECHECK_MS = 15000;

let ioInstance = null;

const onlineUsers = new Map();

const typingUsers = new Map();



function getJwtSecret() {

    return process.env.JWT_SECRET || null;

}

function socketAuthError(err) {
    if (err && (err.code === 'AUTH_UNAVAILABLE' || err.statusCode === 503)) {
        return new Error('Authentication unavailable');
    }
    return new Error('Unauthorized');
}

function bindDecodedSession(socket, decoded) {
    socket.userId = decoded.id;
    socket.userRole = (decoded.role || 'user').toLowerCase();
    socket.authDecoded = decoded;
    socket.sessionCheckedAt = Date.now();
}

function authenticateSocket(socket, next) {
    const token = socket.handshake.auth?.token
        || socket.handshake.headers?.authorization?.replace('Bearer ', '');

    const secret = getJwtSecret();
    if (!secret) {
        return next(new Error('Authentication unavailable'));
    }

    if (!token) {
        return next(new Error('Unauthorized'));
    }

    try {
        const decoded = jwt.verify(token, secret);
        assertJwtSessionValid(decoded);
        bindDecodedSession(socket, decoded);
        next();
    } catch (err) {
        next(socketAuthError(err));
    }
}

function assertOpenSocketSession(socket, { force = false } = {}) {
    if (!socket || socket.authDecoded == null) {
        if (socket && typeof socket.emit === 'function') {
            socket.emit('error', { code: 'UNAUTHORIZED', message: 'Unauthorized' });
        }
        if (socket && typeof socket.disconnect === 'function') {
            socket.disconnect(true);
        }
        return false;
    }
    const now = Date.now();
    if (!force && socket.sessionCheckedAt && (now - socket.sessionCheckedAt) < SOCKET_SESSION_RECHECK_MS) {
        return true;
    }
    try {
        assertJwtSessionValid(socket.authDecoded);
        socket.sessionCheckedAt = now;
        return true;
    } catch (err) {
        const authErr = socketAuthError(err);
        const code = authErr.message === 'Authentication unavailable' ? 'AUTH_UNAVAILABLE' : 'UNAUTHORIZED';
        if (typeof socket.emit === 'function') {
            socket.emit('error', { code, message: authErr.message });
        }
        if (typeof socket.disconnect === 'function') {
            socket.disconnect(true);
        }
        return false;
    }
}



function socketCanAccessConversation(socket, conversationId) {
    if (!socket || socket.userId == null || conversationId == null || conversationId === '') {
        return false;
    }
    const room = `conversation_${conversationId}`;
    if (!socket.rooms || !socket.rooms.has(room)) {
        return false;
    }
    return !!chatService.getConversation(conversationId, socket.userId);
}

function registerChatSocket(io) {

    ioInstance = io;

    io.use(authenticateSocket);



    io.on('connection', (socket) => {

        const userId = socket.userId;



        onlineUsers.set(userId, { socketId: socket.id, connectedAt: Date.now() });

        socket.join(`user_${userId}`);

        io.emit('userOnline', { userId, online: true });



        socket.on('joinConversation', (conversationId) => {

            if (!assertOpenSocketSession(socket, { force: true })) return;

            const conv = chatService.getConversation(conversationId, userId);

            if (!conv) {

                socket.emit('error', { code: 'FORBIDDEN', message: 'Not a participant in this conversation' });

                return;

            }

            socket.join(`conversation_${conversationId}`);

            socket.emit('joinedConversation', { conversationId });

        });



        socket.on('leaveConversation', (conversationId) => {

            socket.leave(`conversation_${conversationId}`);

        });



        socket.on('sendMessage', async (data, callback) => {

            if (!assertOpenSocketSession(socket, { force: true })) {

                if (typeof callback === 'function') {

                    callback({ success: false, error: 'Unauthorized' });

                }

                return;

            }

            try {

                const result = chatService.sendMessage(userId, {

                    conversationId: data.conversationId,

                    receiverId: data.receiverId,

                    content: data.content,

                    messageType: data.messageType || 'text',

                    attachments: data.attachments || []

                });



                const payload = {

                    ...result.message,

                    conversationId: result.conversationId

                };



                io.to(`conversation_${result.conversationId}`).emit('newMessage', payload);

                io.to(`user_${result.recipientId}`).emit('newMessage', payload);



                if (typeof callback === 'function') {

                    callback({ success: true, message: payload });

                }

            } catch (err) {

                if (typeof callback === 'function') {

                    callback({ success: false, error: err.message });

                }

                socket.emit('error', { code: 'SEND_FAILED', message: err.message });

            }

        });



        socket.on('typing', (data) => {

            const { conversationId } = data;

            if (!conversationId) return;

            if (!socketCanAccessConversation(socket, conversationId)) {
                socket.emit('error', { code: 'FORBIDDEN', message: 'Not a participant in this conversation' });
                return;
            }

            const key = `${conversationId}:${userId}`;

            typingUsers.set(key, Date.now());



            socket.to(`conversation_${conversationId}`).emit('typing', {

                conversationId,

                userId,

                isTyping: true

            });



            setTimeout(() => {

                const last = typingUsers.get(key);

                if (last && Date.now() - last >= 3000) {

                    typingUsers.delete(key);

                    socket.to(`conversation_${conversationId}`).emit('typing', {

                        conversationId,

                        userId,

                        isTyping: false

                    });

                }

            }, 3000);

        });



        socket.on('markRead', (data) => {

            if (!assertOpenSocketSession(socket, { force: true })) return;

            try {

                const result = chatService.markAsRead(data.messageId, userId);

                io.to(`conversation_${data.conversationId}`).emit('messageRead', {

                    messageId: data.messageId,

                    userId,

                    readAt: result.readAt

                });

            } catch (err) {

                socket.emit('error', { code: 'READ_FAILED', message: err.message });

            }

        });



        socket.on('deliveryAck', (data) => {

            if (!userId) return;

            const conversationId = data && data.conversationId;

            if (!socketCanAccessConversation(socket, conversationId)) {
                socket.emit('error', { code: 'FORBIDDEN', message: 'Not a participant in this conversation' });
                return;
            }

            try {
                if (data && data.messageId) {
                    chatService.markDelivered(data.messageId, userId);
                }
            } catch (err) {
                socket.emit('error', { code: 'DELIVERY_FAILED', message: err.message });
                return;
            }

            io.to(`conversation_${conversationId}`).emit('messageDelivered', {

                messageId: data.messageId,

                userId,

                deliveredAt: new Date().toISOString()

            });

        });



        socket.on('disconnect', () => {

            onlineUsers.delete(userId);

            io.emit('userOnline', { userId, online: false });

        });

    });

}



function emitToConversation(conversationId, event, data) {

    if (ioInstance) {

        ioInstance.to(`conversation_${conversationId}`).emit(event, data);

    }

}



function emitToUser(userId, event, data) {

    if (ioInstance) {

        ioInstance.to(`user_${userId}`).emit(event, data);

    }

}



function isUserOnline(userId) {

    return onlineUsers.has(userId);

}



function getOnlineUsers() {

    return [...onlineUsers.keys()];

}



function getTypingUsers(conversationId) {

    const users = [];

    const prefix = `${conversationId}:`;

    for (const [key, ts] of typingUsers.entries()) {

        if (key.startsWith(prefix) && Date.now() - ts < 5000) {

            users.push(parseInt(key.split(':')[1], 10));

        }

    }

    return users;

}



function resetState() {

    onlineUsers.clear();

    typingUsers.clear();

}



module.exports = {

    registerChatSocket,

    emitToConversation,

    emitToUser,

    isUserOnline,

    getOnlineUsers,

    getTypingUsers,

    resetState,

    authenticateSocket,

    assertOpenSocketSession,

    socketCanAccessConversation

};


