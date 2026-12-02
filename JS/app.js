const SUPABASE_URL = "https://wkeocswjqlxjvnvcloob.supabase.co";
const SUPABASE_KEY = "sb_publishable_z8t65z_NsfzTrUWl6P6xrA_K9rD_r5E";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ELEMENTOS PRINCIPALES
const login = document.getElementById("login");
const app = document.getElementById("app");
const loginForm = document.getElementById("loginForm");
const logoutBtn = document.getElementById("logoutBtn");
const uploadForm = document.getElementById("uploadForm");
const documentsList = document.getElementById("documentsList");
const loginMessage = document.getElementById("loginMessage");
const uploadMessage = document.getElementById("uploadMessage");
const searchInput = document.getElementById("searchInput");
const currentCategory = document.getElementById("currentCategory");
const studentName = document.getElementById("studentName");

// ELEMENTOS DE REGISTRO
const showRegister = document.getElementById("showRegister");
const registerForm = document.getElementById("registerForm");
const cancelRegister = document.getElementById("cancelRegister");
const registerMessage = document.getElementById("registerMessage");

// VARIABLES
let currentUser = null;
let documents = [];
let selectedCategory = "Todos";

const BUCKET = "documentos";
const TABLA = "alexis_cantor_perez";

// MENSAJES
function showMessage(element, message, error = false) {
    if (!element) return;
    element.textContent = message;
    element.style.color = error ? "#c62828" : "#16803c";
}

// MOSTRAR REGISTRO
showRegister.addEventListener("click", () => {
    registerForm.hidden = false;
    loginForm.hidden = true;
    showRegister.hidden = true;
    loginMessage.textContent = "";
    registerMessage.textContent = "";
});

// CANCELAR REGISTRO
cancelRegister.addEventListener("click", () => {
    registerForm.hidden = true;
    loginForm.hidden = false;
    showRegister.hidden = false;
    registerForm.reset();
    registerMessage.textContent = "";
});

// REGISTRAR USUARIO
registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const fullName = document.getElementById("fullName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;

    if (!fullName || !email || !password) {
        showMessage(registerMessage, "Completa todos los campos.", true);
        return;
    }

    if (password.length < 6) {
        showMessage(registerMessage, "La contraseña debe tener al menos 6 caracteres.", true);
        return;
    }

    showMessage(registerMessage, "Registrando usuario...");

    try {
        const { data, error } = await db.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName
                }
            }
        });

        if (error) throw error;

        registerForm.reset();
        registerForm.hidden = true;
        loginForm.hidden = false;
        showRegister.hidden = false;

        if (data.session) {
            showMessage(loginMessage, "Usuario registrado correctamente.");
            showApplication(data.user);
        } else {
            showMessage(
                loginMessage,
                "Usuario registrado correctamente. Ya puedes iniciar sesión si tu correo está confirmado."
            );
        }

    } catch (error) {
        console.error("Error de registro:", error);
        showMessage(registerMessage, error.message, true);
    }
});

// MOSTRAR LOGIN
function showLogin() {
    login.hidden = false;
    app.hidden = true;
    currentUser = null;
}

// MOSTRAR APLICACIÓN
function showApplication(user) {
    currentUser = user;

    login.hidden = true;
    app.hidden = false;

    studentName.textContent =
        user.user_metadata?.full_name || user.email;

    console.log("Aplicación abierta correctamente.");

    loadDocuments();
}

// COMPROBAR SESIÓN
async function checkSession() {
    try {
        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        if (data.session) {
            showApplication(data.session.user);
        } else {
            showLogin();
        }

    } catch (error) {
        console.error("Error al comprobar sesión:", error);
        showLogin();
    }
}

// INICIAR SESIÓN
loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
        showMessage(loginMessage, "Ingresa tu correo y contraseña.", true);
        return;
    }

    showMessage(loginMessage, "Iniciando sesión...");

    try {
        const { data, error } = await db.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        console.log("INICIO DE SESIÓN CORRECTO");
        console.log(data.user);

        loginForm.reset();
        showApplication(data.user);
        showMessage(loginMessage, "");

    } catch (error) {
        console.error("Error al iniciar sesión:", error);
        showMessage(loginMessage, error.message, true);
    }
});

// CERRAR SESIÓN
logoutBtn.addEventListener("click", async () => {
    try {
        const { error } = await db.auth.signOut();

        if (error) throw error;

        documents = [];
        documentsList.textContent = "No hay documentos registrados.";

        showLogin();

    } catch (error) {
        console.error("Error al cerrar sesión:", error);
        alert(error.message);
    }
});

// PROTEGER TEXTO HTML
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

// SUBIR DOCUMENTOS
uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (!currentUser) return;

    const name = document.getElementById("fileName").value.trim();
    const category = document.getElementById("category").value;
    const file = document.getElementById("fileInput").files[0];

    if (!file || !name || !category) {
        showMessage(uploadMessage, "Completa todos los campos.", true);
        return;
    }

    if (file.size > 20 * 1024 * 1024) {
        showMessage(uploadMessage, "El archivo supera los 20 MB.", true);
        return;
    }

    showMessage(uploadMessage, "Subiendo documento...");

    try {
        const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${currentUser.id}/${crypto.randomUUID()}-${safeFileName}`;

        const { error: storageError } = await db.storage
            .from(BUCKET)
            .upload(path, file);

        if (storageError) throw storageError;

        const { error: databaseError } = await db
            .from(TABLA)
            .insert({
                usuario_id: currentUser.id,
                nombre: name,
                categoria: category,
                storage_path: path,
                ruta: path
            });

        if (databaseError) {
            await db.storage.from(BUCKET).remove([path]);
            throw databaseError;
        }

        uploadForm.reset();

        showMessage(uploadMessage, "Documento guardado correctamente.");

        await loadDocuments();

    } catch (error) {
        console.error("Error al subir documento:", error);
        showMessage(uploadMessage, error.message, true);
    }
});

// CARGAR DOCUMENTOS
async function loadDocuments() {
    if (!currentUser) return;

    documentsList.textContent = "Cargando documentos...";

    try {
        const { data, error } = await db
            .from(TABLA)
            .select("*")
            .eq("usuario_id", currentUser.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        documents = data || [];
        renderDocuments();

        console.log("Documentos cargados:", documents.length);

    } catch (error) {
        console.error("Error al cargar documentos:", error);
        documentsList.textContent =
            "Error al cargar documentos: " + error.message;
    }
}

// MOSTRAR DOCUMENTOS
function renderDocuments() {
    const search = searchInput.value.toLowerCase().trim();

    const filteredDocuments = documents.filter(doc => {
        const matchesSearch =
            doc.nombre.toLowerCase().includes(search);

        const matchesCategory =
            selectedCategory === "Todos" ||
            doc.categoria === selectedCategory;

        return matchesSearch && matchesCategory;
    });

    documentsList.innerHTML = "";

    if (filteredDocuments.length === 0) {
        documentsList.textContent = "No se encontraron documentos.";
        return;
    }

    filteredDocuments.forEach(doc => {
        const card = document.createElement("div");
        card.className = "document-card";

        card.innerHTML = `
            <div class="document-info">
                <strong>${escapeHTML(doc.nombre)}</strong>
                <p>${escapeHTML(doc.categoria)}</p>
            </div>

            <div class="document-actions">
                <button data-action="view" data-id="${doc.id}">
                    Visualizar
                </button>

                <button data-action="edit" data-id="${doc.id}">
                    Editar
                </button>

                <button class="delete-btn"
                    data-action="delete" data-id="${doc.id}">
                    Eliminar
                </button>
            </div>
        `;

        documentsList.appendChild(card);
    });
}

// BUSCADOR
searchInput.addEventListener("input", renderDocuments);

// FILTRAR POR CARPETAS
document.querySelectorAll(".folder-btn").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".folder-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        selectedCategory = button.dataset.category;
        currentCategory.textContent = selectedCategory;

        renderDocuments();
    });
});

// ACCIONES DE DOCUMENTOS
documentsList.addEventListener("click", async (e) => {
    const button = e.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    const doc = documents.find(item => String(item.id) === id);

    if (!doc) return;

    try {
        // VISUALIZAR
        if (action === "view") {
            const { data, error } = await db.storage
                .from(BUCKET)
                .createSignedUrl(doc.storage_path, 60);

            if (error) throw error;

            window.open(data.signedUrl, "_blank", "noopener,noreferrer");
        }

        // EDITAR
        if (action === "edit") {
            const newName = prompt(
                "Escribe el nuevo nombre:",
                doc.nombre
            );

            if (!newName || !newName.trim()) return;

            const { error } = await db
                .from(TABLA)
                .update({ nombre: newName.trim() })
                .eq("id", doc.id)
                .eq("usuario_id", currentUser.id);

            if (error) throw error;

            await loadDocuments();
        }

        // ELIMINAR
        if (action === "delete") {
            const confirmation = confirm(
                "¿Estás seguro de eliminar este documento?"
            );

            if (!confirmation) return;

            const { error: storageError } = await db.storage
                .from(BUCKET)
                .remove([doc.storage_path]);

            if (storageError) throw storageError;

            const { error: databaseError } = await db
                .from(TABLA)
                .delete()
                .eq("id", doc.id)
                .eq("usuario_id", currentUser.id);

            if (databaseError) throw databaseError;

            await loadDocuments();

            alert("Documento eliminado correctamente.");
        }

    } catch (error) {
        console.error("Error en acción del documento:", error);
        alert(error.message);
    }
});

// CAMBIOS DE SESIÓN
db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
        showLogin();
    }
});

// INICIAR SISTEMA
checkSession();