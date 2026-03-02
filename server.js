/**
 * SPA CHATBOT WEBHOOK - WHATSAPP CLOUD API
 * Kết nối với Meta WhatsApp Business API
 */

require('dotenv').config();
const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

// Biến môi trường
const { WHATSAPP_TOKEN, VERIFY_TOKEN, PHONE_NUMBER_ID, PORT = 3000 } = process.env;

// 1. Xác thực Webhook với Meta (Giống hệt Messenger)
app.get('/webhook', (req, res) => {
    let mode = req.query['hub.mode'];
    let token = req.query['hub.verify_token'];
    let challenge = req.query['hub.challenge'];

    if (mode && token) {
        if (mode === 'subscribe' && token === VERIFY_TOKEN) {
            console.log('WHATSAPP_WEBHOOK_VERIFIED');
            res.status(200).send(challenge);
        } else {
            res.sendStatus(403);
        }
    }
});

// 2. Nhận tin nhắn từ WhatsApp
app.post('/webhook', (req, res) => {
    let body = req.body;

    // Kiểm tra cấu trúc payload của WhatsApp
    if (body.object === 'whatsapp_business_account') {
        if (body.entry && body.entry[0].changes && body.entry[0].changes[0].value.messages && body.entry[0].changes[0].value.messages[0]) {
            
            let phoneNumber = body.entry[0].changes[0].value.messages[0].from; // SĐT người gửi
            let message = body.entry[0].changes[0].value.messages[0]; // Nội dung tin nhắn

            // Xử lý nếu là tin nhắn văn bản
            if (message.type === 'text') {
                handleTextMessage(phoneNumber, message.text.body);
            } 
            // Xử lý nếu người dùng bấm nút (Interactive Button Reply)
            else if (message.type === 'interactive' && message.interactive.type === 'button_reply') {
                handleButtonReply(phoneNumber, message.interactive.button_reply.id);
            }
        }
        res.status(200).send('EVENT_RECEIVED');
    } else {
        res.sendStatus(404);
    }
});

// 3. Xử lý tin nhắn Text thông thường
function handleTextMessage(phoneNumber, text) {
    let textLower = text.toLowerCase();
    
    if (textLower.includes('xin chào') || textLower.includes('hi') || textLower.includes('hello')) {
        sendInteractiveButtons(phoneNumber, 
            "Dạ em chào anh/chị 🌸. Chào mừng đến với Mộc Trà SPA. Hôm nay anh/chị muốn nuông chiều bản thân với dịch vụ nào ạ?", 
            [
                { id: "BOOKING_FLOW", title: "📅 Đặt lịch" },
                { id: "SERVICES_FLOW", title: "💆‍♀️ Xem Dịch vụ" },
                { id: "PROMO_FLOW", title: "🎁 Ưu đãi" }
            ]
        );
    } else {
        // Fallback
        sendInteractiveButtons(phoneNumber, 
            "Dạ em chưa rõ ý ạ. Anh/chị có muốn gặp trực tiếp Chuyên viên tư vấn không ạ?", 
            [
                { id: "HANDOFF", title: "👩‍⚕️ Gặp Chuyên viên" },
                { id: "WELCOME", title: "🔙 Menu Chính" }
            ]
        );
    }
}

// 4. Xử lý khi khách bấm nút (Button Reply)
function handleButtonReply(phoneNumber, payloadId) {
    switch(payloadId) {
        case 'WELCOME':
            sendInteractiveButtons(phoneNumber, "Dạ Menu chính đây ạ 🌸", [
                { id: "BOOKING_FLOW", title: "📅 Đặt lịch" },
                { id: "SERVICES_FLOW", title: "💆‍♀️ Xem Dịch vụ" }
            ]);
            break;
        case 'SERVICES_FLOW':
            sendInteractiveButtons(phoneNumber, "Dạ SPA tụi em có các liệu trình sau, anh/chị quan tâm nhóm nào ạ?", [
                { id: "BOOKING_PROMPT", title: "🧖‍♀️ Chăm sóc da" },
                { id: "BOOKING_PROMPT", title: "💆‍♀️ Massage Body" }
            ]);
            break;
        case 'BOOKING_FLOW':
        case 'BOOKING_PROMPT':
            // WhatsApp không hỗ trợ mở Webview pop-up như Messenger, nên ta gửi Text kèm Link
            sendTextMessage(phoneNumber, "Dạ vâng! Để tiết kiệm thời gian, anh/chị vui lòng bấm vào link form dưới đây để đặt lịch nhé ✨:\n\n👉 https://form.thaytheanh.demo/spa-booking");
            break;
        case 'PROMO_FLOW':
            sendInteractiveButtons(phoneNumber, "Dạ đang có ưu đãi GIẢM 30% Gội đầu dưỡng sinh. Anh/chị đặt lịch luôn nhé 🎁", [
                { id: "BOOKING_FLOW", title: "🎟️ Đặt Lịch Ngay" },
                { id: "WELCOME", title: "🔙 Quay lại" }
            ]);
            break;
        case 'HANDOFF':
            sendTextMessage(phoneNumber, "Dạ em đã báo Chuyên viên. Anh/chị vui lòng chờ trong giây lát nhé! 🌸");
            break;
    }
}

// Hàm gửi tin nhắn Text thuần
async function sendTextMessage(to, textContent) {
    const data = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "text",
        "text": { "body": textContent }
    };
    await callWhatsAppAPI(data);
}

// Hàm gửi tin nhắn có Nút bấm (Tối đa 3 nút)
async function sendInteractiveButtons(to, bodyText, buttonsArray) {
    // Format lại mảng buttons cho đúng chuẩn WhatsApp
    const formattedButtons = buttonsArray.map(btn => ({
        "type": "reply",
        "reply": { "id": btn.id, "title": btn.title }
    }));

    const data = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to,
        "type": "interactive",
        "interactive": {
            "type": "button",
            "body": { "text": bodyText },
            "action": { "buttons": formattedButtons }
        }
    };
    await callWhatsAppAPI(data);
}

// Gọi Meta API
async function callWhatsAppAPI(data) {
    try {
        await axios.post(`https://graph.facebook.com/v19.0/${PHONE_NUMBER_ID}/messages`, data, {
            headers: {
                'Authorization': `Bearer ${WHATSAPP_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });
        console.log('Đã gửi tin nhắn WhatsApp thành công!');
    } catch (error) {
        console.error('Lỗi WhatsApp API:', error.response ? JSON.stringify(error.response.data) : error.message);
    }
}

app.listen(PORT, () => {
    console.log(`[SPA WhatsApp Bot] đang chạy tại port ${PORT}`);
});
