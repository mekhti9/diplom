const state = {
  rooms: [],
  selectedRoom: null,
  checkIn: "",
  checkOut: "",
  guests: 2,
};

const GRAPHQL_ENDPOINT = (() => {
  const params = new URLSearchParams(window.location.search);
  if (params.has("api")) {
    return params.get("api");
  }
  if (window.location.protocol === "file:") {
    return "http://localhost:8001/graphql";
  }
  return "/graphql";
})();

const demoRooms = [
  {
    name: "Стандарт с видом на город",
    description: "Кровать queen-size, рабочая зона, душ с тропической лейкой, завтрак включен.",
    price: 7600,
  },
  {
    name: "Делюкс у набережной",
    description: "Панорамные окна, king-size кровать, лаунж-кресло, кофемашина и поздний выезд.",
    price: 12400,
  },
  {
    name: "Семейный номер",
    description: "Две комнаты, детская зона, ванна, мини-кухня и размещение до четырех гостей.",
    price: 15800,
  },
  {
    name: "Премиум люкс Aurora",
    description: "Отдельная гостиная, терраса, SPA-доступ, трансфер и персональный консьерж.",
    price: 23800,
  },
];

const roomImages = [
  "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=900&q=80",
];

const elements = {
  roomsGrid: document.querySelector("#roomsGrid"),
  statusLine: document.querySelector("#statusLine"),
  seedRoomsButton: document.querySelector("#seedRoomsButton"),
  refreshRoomsButton: document.querySelector("#refreshRoomsButton"),
  bookingForm: document.querySelector("#booking"),
  guestForm: document.querySelector("#guestForm"),
  reserveButton: document.querySelector("#reserveButton"),
  summaryBox: document.querySelector("#summaryBox"),
  noticeBox: document.querySelector("#noticeBox"),
  loadHistoryButton: document.querySelector("#loadHistoryButton"),
  historyList: document.querySelector("#historyList"),
  checkInInput: document.querySelector("#checkInInput"),
  checkOutInput: document.querySelector("#checkOutInput"),
  guestInput: document.querySelector("#guestInput"),
  queryInput: document.querySelector("#queryInput"),
};

function formatCurrency(value) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => (
    {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]
  ));
}

function toDateInputValue(date) {
  return date.toISOString().slice(0, 10);
}

function getNights() {
  if (!state.checkIn || !state.checkOut) {
    return 1;
  }
  const start = new Date(`${state.checkIn}T00:00:00`);
  const end = new Date(`${state.checkOut}T00:00:00`);
  const diff = Math.round((end - start) / 86400000);
  return Math.max(diff, 1);
}

async function graphql(query, variables = {}) {
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json();
  if (!response.ok || payload.errors?.length) {
    const message = payload.errors?.[0]?.message || "GraphQL request failed";
    throw new Error(message);
  }
  return payload.data;
}

function setNotice(message, type = "success") {
  elements.noticeBox.hidden = false;
  elements.noticeBox.className = type === "error" ? "notice error" : "notice";
  elements.noticeBox.textContent = message;
}

function clearNotice() {
  elements.noticeBox.hidden = true;
  elements.noticeBox.textContent = "";
}

function renderSummary() {
  state.checkIn = elements.checkInInput.value;
  state.checkOut = elements.checkOutInput.value;
  state.guests = Number(elements.guestInput.value || 1);
  const nights = getNights();

  if (!state.selectedRoom) {
    elements.summaryBox.innerHTML = "<span>Выберите номер, чтобы оформить бронирование.</span>";
    elements.reserveButton.disabled = true;
    return;
  }

  const total = state.selectedRoom.price * nights;
  elements.reserveButton.disabled = false;
  elements.summaryBox.innerHTML = `
    <div class="summary-row"><span>Номер</span><strong>${escapeHTML(state.selectedRoom.name)}</strong></div>
    <div class="summary-row"><span>Даты</span><strong>${escapeHTML(state.checkIn)} → ${escapeHTML(state.checkOut)}</strong></div>
    <div class="summary-row"><span>Гости</span><strong>${state.guests}</strong></div>
    <div class="summary-row"><span>Ночей</span><strong>${nights}</strong></div>
    <div class="summary-row"><span>Итого</span><strong>${formatCurrency(total)}</strong></div>
  `;
}

function getRoomTags(room) {
  const tags = ["завтрак", "Wi-Fi"];
  const description = room.description.toLowerCase();
  if (description.includes("spa")) tags.push("SPA");
  if (description.includes("терраса") || description.includes("панорам")) tags.push("вид");
  if (description.includes("семей")) tags.push("семья");
  return tags;
}

function renderRooms() {
  if (!state.rooms.length) {
    elements.roomsGrid.innerHTML = "";
    elements.statusLine.textContent = "Номеров пока нет. Добавьте демо-номера одной кнопкой.";
    return;
  }

  elements.statusLine.textContent = `Найдено номеров: ${state.rooms.length}`;
  elements.roomsGrid.innerHTML = state.rooms
    .map((room, index) => {
      const image = roomImages[index % roomImages.length];
      const tags = getRoomTags(room).map((tag) => `<span class="pill">${tag}</span>`).join("");
      return `
        <article class="room-card">
          <div class="room-image" style="background-image: url('${escapeHTML(image)}')"></div>
          <div class="room-body">
            <div class="room-title">
              <h3>${escapeHTML(room.name)}</h3>
              <span class="price">${formatCurrency(room.price)}</span>
            </div>
            <p>${escapeHTML(room.description)}</p>
            <div class="room-meta">${tags}</div>
            <button class="primary-button" type="button" data-room-id="${escapeHTML(room.id)}">Выбрать</button>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadRooms() {
  const query = elements.queryInput.value.trim();
  elements.statusLine.textContent = "Загружаю номера...";
  clearNotice();
  try {
    const data = await graphql(
      `query Rooms($query: String) {
        products(pagination: { skip: 0, take: 24 }, query: $query) {
          id
          name
          description
          price
        }
      }`,
      { query: query || null },
    );
    state.rooms = data.products;
    if (state.selectedRoom && !state.rooms.some((room) => room.id === state.selectedRoom.id)) {
      state.selectedRoom = null;
    }
    renderRooms();
    renderSummary();
  } catch (error) {
    elements.statusLine.textContent = "Не удалось загрузить номера.";
    setNotice(`Проверьте, что GraphQL API доступен: ${error.message}`, "error");
  }
}

async function seedRooms() {
  elements.seedRoomsButton.disabled = true;
  elements.seedRoomsButton.textContent = "Добавляю...";
  clearNotice();
  try {
    const existingNames = new Set(state.rooms.map((room) => room.name));
    const roomsToCreate = demoRooms.filter((room) => !existingNames.has(room.name));
    if (!roomsToCreate.length) {
      setNotice("Демо-номера уже есть в каталоге.");
      return;
    }
    for (const room of roomsToCreate) {
      await graphql(
        `mutation CreateProduct($product: ProductInput!) {
          createProduct(product: $product) {
            id
          }
        }`,
        { product: room },
      );
    }
    setNotice(`Демо-номера добавлены в каталог: ${roomsToCreate.length}.`);
    await loadRooms();
  } catch (error) {
    setNotice(`Не удалось добавить демо-номера: ${error.message}`, "error");
  } finally {
    elements.seedRoomsButton.disabled = false;
    elements.seedRoomsButton.textContent = "Добавить демо-номера";
  }
}

async function createReservation(event) {
  event.preventDefault();
  if (!state.selectedRoom) {
    return;
  }

  renderSummary();
  const nights = getNights();
  const guestName = document.querySelector("#guestNameInput").value.trim();
  const guestEmail = document.querySelector("#guestEmailInput").value.trim();
  const guestPhone = document.querySelector("#guestPhoneInput").value.trim();
  const guestRecord = `${guestName} | ${guestEmail} | ${guestPhone} | ${state.checkIn}-${state.checkOut} | ${state.guests} guests`;

  elements.reserveButton.disabled = true;
  elements.reserveButton.textContent = "Бронирую...";
  clearNotice();

  try {
    const accountData = await graphql(
      `mutation CreateAccount($account: AccountInput!) {
        createAccount(account: $account) {
          id
        }
      }`,
      { account: { name: guestRecord } },
    );

    const orderData = await graphql(
      `mutation CreateOrder($order: OrderInput!) {
        createOrder(order: $order) {
          id
          totalPrice
        }
      }`,
      {
        order: {
          accountId: accountData.createAccount.id,
          products: [{ id: state.selectedRoom.id, quantity: nights }],
        },
      },
    );

    setNotice(`Бронь создана: ${orderData.createOrder.id}. Сумма ${formatCurrency(orderData.createOrder.totalPrice)}.`);
    await loadHistory();
  } catch (error) {
    setNotice(`Не удалось создать бронь: ${error.message}`, "error");
  } finally {
    elements.reserveButton.disabled = false;
    elements.reserveButton.textContent = "Забронировать";
  }
}

async function loadHistory() {
  elements.historyList.textContent = "Загружаю гостей...";
  try {
    const data = await graphql(
      `query Accounts {
        accounts(pagination: { skip: 0, take: 8 }) {
          id
          name
          orders {
            id
            totalPrice
          }
        }
      }`,
    );
    if (!data.accounts.length) {
      elements.historyList.textContent = "Пока нет бронирований.";
      return;
    }
    elements.historyList.innerHTML = data.accounts
      .map((account) => {
        const total = account.orders.reduce((sum, order) => sum + order.totalPrice, 0);
        return `
          <article class="history-item">
            <span><strong>${escapeHTML(account.name)}</strong><br>${escapeHTML(account.id)}</span>
            <span>${account.orders.length} броней · ${formatCurrency(total)}</span>
          </article>
        `;
      })
      .join("");
  } catch (error) {
    elements.historyList.textContent = "История недоступна.";
    setNotice(`Не удалось загрузить историю: ${error.message}`, "error");
  }
}

function setDefaultDates() {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const afterTomorrow = new Date(today);
  afterTomorrow.setDate(today.getDate() + 2);
  elements.checkInInput.value = toDateInputValue(tomorrow);
  elements.checkOutInput.value = toDateInputValue(afterTomorrow);
  state.checkIn = elements.checkInInput.value;
  state.checkOut = elements.checkOutInput.value;
}

elements.roomsGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-room-id]");
  if (!button) {
    return;
  }
  state.selectedRoom = state.rooms.find((room) => room.id === button.dataset.roomId);
  renderSummary();
  document.querySelector(".booking-card").scrollIntoView({ behavior: "smooth", block: "start" });
});

elements.bookingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  renderSummary();
  loadRooms();
});

elements.guestForm.addEventListener("submit", createReservation);
elements.seedRoomsButton.addEventListener("click", seedRooms);
elements.refreshRoomsButton.addEventListener("click", loadRooms);
elements.loadHistoryButton.addEventListener("click", loadHistory);
elements.checkInInput.addEventListener("change", renderSummary);
elements.checkOutInput.addEventListener("change", renderSummary);
elements.guestInput.addEventListener("input", renderSummary);

setDefaultDates();
loadRooms();
