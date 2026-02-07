// 1. CONFIGURACIÓN (Tus datos de Supabase ya están integrados)
const supabaseUrl = 'https://fkgemwrkpgydpqweddrf.supabase.co'; 
const supabaseKey = 'sb_publishable_kkjmpWbv24BJUSnQFXWt0g_SQKqjeHc';
const _supabase = supabase.createClient(supabaseUrl, supabaseKey);

// 2. LÓGICA DE INTERFAZ (Nuevas pestañas animadas)
function switchTab(type) {
    const loginSec = document.getElementById('login-section');
    const regSec = document.getElementById('reg-section');
    const btnLogin = document.getElementById('btn-login');
    const btnReg = document.getElementById('btn-reg');

    if (type === 'login') {
        loginSec.classList.add('active-form');
        regSec.classList.remove('active-form');
        btnLogin.classList.add('active');
        btnReg.classList.remove('active');
    } else {
        regSec.classList.add('active-form');
        loginSec.classList.remove('active-form');
        btnReg.classList.add('active');
        btnLogin.classList.remove('active');
    }
}

// 3. LÓGICA DE REGISTRO
async function signUp() {
    const user = document.getElementById('reg-user').value;
    const email = document.getElementById('reg-email').value;
    const pass = document.getElementById('reg-pass').value;

    if (!user || !email || !pass) {
        alert("Mundix necesita todos tus datos para crear tu mundo.");
        return;
    }

    const { data, error } = await _supabase.auth.signUp({
        email: email,
        password: pass,
        options: {
            data: { username: user }
        }
    });

    if (error) {
        alert("Error: " + error.message);
    } else {
        alert("¡Bienvenido a Mundix! Tu cuenta ha sido creada.");
        switchTab('login'); // Cambia a la pestaña de login automáticamente
    }
}

// 4. LÓGICA DE LOGIN
async function signIn() {
    const email = document.getElementById('log-email').value;
    const pass = document.getElementById('log-pass').value;

    if (!email || !pass) {
        alert("Ingresa tus credenciales para acceder a Mundix");
        return;
    }

    const { data, error } = await _supabase.auth.signInWithPassword({
        email: email,
        password: pass
    });

    if (error) {
        alert("Acceso denegado: " + error.message);
    } else {
        // Redirigir al Home de Mundix
        window.location.href = "home.html"; 
    }
}