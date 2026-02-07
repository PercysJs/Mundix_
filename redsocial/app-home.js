const supabaseUrl = 'https://fkgemwrkpgydpqweddrf.supabase.co'; 
const supabaseKey = 'sb_publishable_kkjmpWbv24BJUSnQFXWt0g_SQKqjeHc';
const _supabase = supabase.createClient(supabaseUrl, supabaseKey);

let currentUser = null, chatPartnerId = null, allUsers = [], presenceChannel = null, typingTimeout = null;

window.onload = async () => {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) { window.location.href = "index.html"; return; }
    currentUser = user;
    await loadMyProfile();
    await loadUsers();
    listenMessages();
    setupPresenceAndTyping(); // Esta función maneja el "escribiendo"
};

async function loadMyProfile() {
    const { data } = await _supabase.from('profiles').select('username').eq('id', currentUser.id).single();
    document.getElementById('my-username').innerText = data?.username || "Usuario";
}

// --- NAVEGACIÓN MÓVIL ---
async function selectUser(id, name) {
    chatPartnerId = id;
    
    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.add('hide-mobile');
        document.getElementById('chat-viewport').classList.add('chat-active-mobile');
    }

    document.getElementById('chat-welcome').style.display = 'none';
    document.getElementById('chat-container').style.display = 'flex';
    document.getElementById('chat-partner-name').innerText = name;
    
    // Limpiar indicador al cambiar de chat
    document.getElementById('typing-indicator').innerText = "";
    loadMessages();
}

function closeChatMobile() {
    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('hide-mobile');
        document.getElementById('chat-viewport').classList.remove('chat-active-mobile');
    }
    chatPartnerId = null;
}

// --- REALTIME: PRESENCIA Y ESCRIBIENDO (REPARADO) ---
function setupPresenceAndTyping() {
    presenceChannel = _supabase.channel('mundix-live', { 
        config: { presence: { key: currentUser.id } } 
    });

    presenceChannel
    .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        allUsers.forEach(u => {
            const isOnline = !!state[u.id];
            const el = document.getElementById(`user-${u.id}`);
            if (el) el.style.borderLeft = isOnline ? "4px solid #4ade80" : "none";
            if(chatPartnerId === u.id) {
                document.getElementById('status-dot-navbar').className = isOnline ? 'status-dot status-online' : 'status-dot';
            }
        });
    })
    // ESCUCHAR CUANDO OTROS ESCRIBEN
    .on('broadcast', { event: 'typing' }, (payload) => {
        if (payload.payload.userId === chatPartnerId) {
            const indicator = document.getElementById('typing-indicator');
            indicator.innerText = payload.payload.isTyping ? "escribiendo..." : "";
        }
    })
    .subscribe(async (s) => {
        if (s === 'SUBSCRIBED') await presenceChannel.track({ online_at: new Date().toISOString() });
    });
}

// ENVIAR SEÑAL DE QUE ESTOY ESCRIBIENDO
function handleTyping() {
    if (!chatPartnerId || !presenceChannel) return;

    // Enviar señal de inicio
    presenceChannel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: currentUser.id, isTyping: true }
    });

    // Temporizador para quitar el "escribiendo" tras 2 segundos de inactividad
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        presenceChannel.send({
            type: 'broadcast',
            event: 'typing',
            payload: { userId: currentUser.id, isTyping: false }
        });
    }, 2000);
}

// --- MENSAJES ---
async function loadMessages() {
    if (!chatPartnerId) return;
    const { data } = await _supabase.from('messages').select('*')
        .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${chatPartnerId}),and(sender_id.eq.${chatPartnerId},receiver_id.eq.${currentUser.id})`)
        .order('created_at', { ascending: true });

    const box = document.getElementById('messages-box');
    box.innerHTML = (data || []).map(m => {
        const mine = m.sender_id === currentUser.id;
        let body = m.content.startsWith('IMG_URL:') 
            ? `<img src="${m.content.replace('IMG_URL:','')}" class="chat-img-display" onclick="window.open(this.src)">` 
            : m.content;
        return `<div class="message ${mine ? 'sent' : 'received'}">${body}</div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
}

async function sendMessage() {
    const input = document.getElementById('msg-input');
    if (!input.value.trim() || !chatPartnerId) return;
    const text = input.value;
    input.value = '';

    // Avisar que ya no escribimos al enviar
    presenceChannel.send({ 
        type: 'broadcast', 
        event: 'typing', 
        payload: { userId: currentUser.id, isTyping: false } 
    });

    await _supabase.from('messages').insert([{ sender_id: currentUser.id, receiver_id: chatPartnerId, content: text }]);
}

// --- IMÁGENES COMPRIMIDAS ---
async function uploadImage(input) {
    const file = input.files[0];
    if (!file || !chatPartnerId) return;
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = async (e) => {
        const img = new Image();
        img.src = e.target.result;
        img.onload = async () => {
            const canvas = document.createElement('canvas');
            const max = 800;
            let w = img.width, h = img.height;
            if (w > max) { h = (max/w)*h; w = max; }
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            canvas.toBlob(async (blob) => {
                const path = `${currentUser.id}/${Date.now()}.jpg`;
                await _supabase.storage.from('chat-media').upload(path, blob);
                const { data: { publicUrl } } = _supabase.storage.from('chat-media').getPublicUrl(path);
                await _supabase.from('messages').insert([{ sender_id: currentUser.id, receiver_id: chatPartnerId, content: `IMG_URL:${publicUrl}` }]);
            }, 'image/jpeg', 0.7);
        };
    };
}

function listenMessages() {
    _supabase.channel('db-messages').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => loadMessages()).subscribe();
}

async function loadUsers() {
    const { data } = await _supabase.from('profiles').select('*').neq('id', currentUser.id);
    allUsers = data || [];
    renderUsers(allUsers);
}

function renderUsers(users) {
    document.getElementById('users-list').innerHTML = users.map(u => `
        <li class="user-item" id="user-${u.id}" onclick="selectUser('${u.id}', '${u.username}')">
            <strong>${u.username}</strong>
        </li>
    `).join('');
}

function filterUsers() {
    const t = document.getElementById('search-input').value.toLowerCase();
    renderUsers(allUsers.filter(u => u.username.toLowerCase().includes(t)));
}

function handleKeyPress(e) { if(e.key === 'Enter') sendMessage(); }

async function signOut() { 
    if(confirm("¿Estás seguro de que quieres cerrar sesión?")) { 
        await _supabase.auth.signOut(); 
        window.location.href = "index.html"; 
    } 
}