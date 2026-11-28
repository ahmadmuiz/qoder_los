(function () {
  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  ready(function () {
    document.querySelectorAll("[data-confirm]").forEach(function (form) {
      form.addEventListener("submit", function (event) {
        var message = form.getAttribute("data-confirm") || "Lanjutkan aksi ini?";
        if (!window.confirm(message)) event.preventDefault();
      });
    });

    document.querySelectorAll("[data-print]").forEach(function (button) {
      button.addEventListener("click", function () {
        window.print();
      });
    });

    document.querySelectorAll("[data-table-filter]").forEach(function (input) {
      var table = document.querySelector(input.getAttribute("data-table-filter"));
      if (!table) return;
      var emptyRow = table.querySelector("[data-filter-empty]");
      input.addEventListener("input", function () {
        var q = input.value.trim().toLowerCase();
        var visible = 0;
        table.querySelectorAll("tbody tr[data-search]").forEach(function (row) {
          var hit = !q || (row.getAttribute("data-search") || "").toLowerCase().indexOf(q) >= 0;
          row.classList.toggle("hide", !hit);
          if (hit) visible += 1;
        });
        if (emptyRow) emptyRow.classList.toggle("hide", visible > 0);
      });
    });

    document.querySelectorAll("[data-rate-type]").forEach(function (select) {
      var scope = select.closest("form") || document;
      function sync() {
        var floating = select.value === "FLOATING";
        scope.querySelectorAll("[data-when-floating]").forEach(function (el) {
          el.classList.toggle("hide", !floating);
        });
        scope.querySelectorAll("[data-when-fixed]").forEach(function (el) {
          el.classList.toggle("hide", floating);
        });
      }
      select.addEventListener("change", sync);
      sync();
    });

    document.querySelectorAll("form[data-money]").forEach(function (form) {
      form.querySelectorAll("[data-money-input]").forEach(function (input) {
        var initial = input.value;
        function format() {
          var digits = input.value.replace(/[^\d]/g, "");
          input.value = digits ? Number(digits).toLocaleString("id-ID") : "";
        }
        input.placeholder = "0";
        if (initial && /^\d+$/.test(initial)) {
          input.value = Number(initial).toLocaleString("id-ID");
        }
        input.addEventListener("input", format);
        input.addEventListener("blur", function () {
          var digits = input.value.replace(/[^\d]/g, "");
          var hint = input.parentElement && input.parentElement.querySelector("[data-money-hint]");
          if (hint) hint.textContent = digits ? "Rp " + Number(digits).toLocaleString("id-ID") : "";
        });
      });
      form.addEventListener("submit", function () {
        form.querySelectorAll("[data-money-input]").forEach(function (input) {
          var wrapper = document.createElement("input");
          wrapper.type = "hidden";
          wrapper.name = input.name;
          wrapper.value = input.value.replace(/[^\d]/g, "");
          input.removeAttribute("name");
          form.appendChild(wrapper);
        });
      });
    });

    var copyButtons = document.querySelectorAll("[data-copy]");
    copyButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var target = document.querySelector(button.getAttribute("data-copy"));
        if (!target) return;
        var text = target.textContent || "";
        navigator.clipboard.writeText(text).then(
          function () {
            var old = button.textContent;
            button.textContent = "Tersalin";
            setTimeout(function () {
              button.textContent = old;
            }, 1400);
          },
          function () {},
        );
      });
    });

    document.querySelectorAll("a[href^='#']").forEach(function (link) {
      link.addEventListener("click", function () {
        var id = link.getAttribute("href").slice(1);
        var target = document.getElementById(id);
        if (!target) return;
        var details = target.tagName === "DETAILS" ? target : target.querySelector("details");
        if (details) details.open = true;
      });
    });
  });
})();
