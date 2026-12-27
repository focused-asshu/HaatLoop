self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("HaatLoop", {
      body: "Open your inbox for an order update.",
      tag: "haatloop-orders",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/notifications"));
});
