// Importando funções do Firebase Authentication
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import { 
    getAuth, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";

// Configuração do Firebase
const firebaseConfig = {
  apiKey: "AIzaSyA0VoWMLTJIyI54Pj0P5T75gCH6KpgAcbk",
  authDomain: "mikaelfmts.firebaseapp.com",
  projectId: "mikaelfmts",
  storageBucket: "mikaelfmts.appspot.com",
  messagingSenderId: "516762612351",
  appId: "1:516762612351:web:f8a0f229ffd5def8ec054a"
};

// Inicializa o Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const NO_ACCESS_MESSAGE = "Esta conta não tem acesso ao painel administrativo.";

/**
 * Pergunta ao backend se o usuário logado é administrador.
 * Retorna true/false quando a resposta chega e null quando não dá para confirmar.
 */
export async function hasAdminAccess(user) {
    try {
        const token = await user.getIdToken();
        const response = await fetch("/api/account?action=me", {
            headers: { Authorization: `Bearer ${token}` }
        });
        if (!response.ok) return null;
        const data = await response.json();
        return data?.isAdmin === true;
    } catch {
        return null;
    }
}

// Função para verificar autenticação: exige login E permissão de administrador
export function checkAuth() {
    return new Promise((resolve, reject) => {
        onAuthStateChanged(auth, async (user) => {
            if (!user) {
                // Não está logado, redireciona para login
                console.log("Usuário não autenticado, redirecionando...");
                window.location.href = 'login.html';
                reject('Usuário não autenticado');
                return;
            }

            const isAdmin = await hasAdminAccess(user);
            if (isAdmin === false) {
                console.log("Usuário sem permissão de administrador, saindo...");
                await signOut(auth).catch(() => {});
                window.location.href = 'index.html';
                reject(NO_ACCESS_MESSAGE);
                return;
            }

            console.log("Usuário autenticado:", user.email);
            resolve(user);
        });
    });
}

// Função para fazer login
export function doLogin(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
}

// Função para fazer logout
export function doLogout() {
    return signOut(auth).then(() => {
        console.log("Logout realizado com sucesso");
        window.location.href = 'login.html';
    });
}

// Se este script estiver sendo executado na página de login, configura o formulário
if (window.location.pathname.includes('login.html')) {
    document.addEventListener('DOMContentLoaded', () => {
        const loginForm = document.getElementById('login-form');
        const errorElement = document.getElementById('error-message');

        function showError(message) {
            if (!errorElement) return;
            errorElement.textContent = message;
            errorElement.classList.remove('hidden');
        }
        
        // Verifica se já está logado
        onAuthStateChanged(auth, async (user) => {
            if (!user) return;
            const isAdmin = await hasAdminAccess(user);
            if (isAdmin === false) {
                await signOut(auth).catch(() => {});
                showError(NO_ACCESS_MESSAGE);
                return;
            }
            // Se já estiver logado como administrador, redireciona para admin-chat.html
            window.location.href = 'admin-chat.html';
        });
        
        // Configuração do formulário de login
        if (loginForm) {
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                
                const email = document.getElementById('email').value;
                const password = document.getElementById('password').value;

                errorElement?.classList.add('hidden');

                try {
                    const credential = await signInWithEmailAndPassword(auth, email, password);
                    const isAdmin = await hasAdminAccess(credential.user);
                    if (isAdmin === false) {
                        await signOut(auth).catch(() => {});
                        showError(NO_ACCESS_MESSAGE);
                        return;
                    }
                    window.location.href = 'admin-chat.html';
                } catch (error) {
                    let mensagemErro;

                    switch (error.code) {
                        case 'auth/invalid-email':
                            mensagemErro = 'Email inválido.';
                            break;
                        case 'auth/user-disabled':
                            mensagemErro = 'Esta conta foi desativada.';
                            break;
                        case 'auth/user-not-found':
                            mensagemErro = 'Usuário não encontrado.';
                            break;
                        case 'auth/wrong-password':
                            mensagemErro = 'Senha incorreta.';
                            break;
                        case 'auth/too-many-requests':
                            mensagemErro = 'Muitas tentativas. Tente novamente mais tarde.';
                            break;
                        default:
                            mensagemErro = `Erro no login: ${error.message}`;
                    }

                    showError(mensagemErro);
                }
            });
        }
    });
}
