/* Review pages backed by the PostgreSQL review/comment APIs. */
window.ReviewPages = (() => {
  const $ = Site.$,
    esc = Site.escape;
  let products = [],
    mine = [],
    reviewable = [];
  const product = (id) => products.find((p) => p.id === Number(id));
  const productName = (id) => product(id)?.name || "Unavailable product";
  function productSummary(id) {
    const p = product(id);
    return p
      ? `<div class="selected-product"><div class="mini-product">${Site.bottle(p.id - 1, p.name)}</div><div><h3>${esc(p.name)}</h3><p>${esc(p.productType)} · ${Site.money(p.unitPrice)}</p></div></div>`
      : "";
  }
  async function init(kind) {
    try {
      const [catalogue, data, eligible] = await Promise.all([
        Site.products(),
        Site.api("/api/review/retrieve/all"),
        kind === "create"
          ? Site.api("/api/review/eligibleProducts")
          : Promise.resolve(null),
      ]);
      products = catalogue;
      mine = data.reviews;
      reviewable = eligible?.products || [];
      if (kind === "reviews") list();
      else if (kind === "delete") await remove();
      else editor(kind);
    } catch (error) {
      const target = $("#pageError") || $("#message") || $("#deleteContent");
      Site.message(
        target,
        `${error.message} Reload the page to try again.`,
        "error",
      );
      if ($("#reviewLayout")) $("#reviewLayout").hidden = true;
      if ($("#reviewCount"))
        $("#reviewCount").textContent = "Reviews could not be loaded.";
    }
  }
  function list() {
    const query = new URLSearchParams(location.search);
    if (query.has("created"))
      Site.message($("#message"), "Your review was published.", "success");
    if (query.has("updated"))
      Site.message($("#message"), "Your review was updated.", "success");
    if (query.has("deleted"))
      Site.message(
        $("#message"),
        "Your review and its comments were deleted.",
        "success",
      );
    if (["created", "updated", "deleted"].some((key) => query.has(key))) {
      ["created", "updated", "deleted"].forEach((key) => query.delete(key));
      const search = query.toString();
      history.replaceState(
        history.state,
        "",
        location.pathname + (search ? "?" + search : "") + location.hash,
      );
    }
    const discussions = new Map(),
      expanded = new Set(),
      loading = new Map();
    const discussionMarkup = (review) => {
      const comments = discussions.get(review.id);
      return `<details class="review-discussion" data-review-comments="${review.id}"${expanded.has(review.id) ? " open" : ""}><summary>View comments${comments ? " (" + comments.length + ")" : ""}</summary><div class="review-discussion-content" aria-live="polite">${comments ? ReviewComments.markup({ ...review, comments }) : '<p class="comment-author-note">Loading comments...</p>'}</div></details>`;
    };
    const loadComments = (reviewId) => {
      if (loading.has(reviewId)) return loading.get(reviewId);
      const request = (async () => {
        const data = await Site.api("/api/comment/retrieve/" + reviewId);
        const comments = ReviewComments.visible(data.comments);
        discussions.set(reviewId, comments);
        const details = $('[data-review-comments="' + reviewId + '"]'),
          review = mine.find((r) => r.id === reviewId);
        if (details && review) {
          $("summary", details).textContent =
            "View comments (" + comments.length + ")";
          $(".review-discussion-content", details).innerHTML =
            ReviewComments.markup({ ...review, comments });
        }
      })().finally(() => loading.delete(reviewId));
      loading.set(reviewId, request);
      return request;
    };
    const showComments = async (details) => {
      const reviewId = Number(details.dataset.reviewComments);
      try {
        await loadComments(reviewId);
      } catch (error) {
        $(".review-discussion-content", details).innerHTML =
          `<p class="notice notice-error" role="alert">${esc(error.message)}</p><button type="button" class="button button-small" data-retry-comments>Try again</button>`;
      }
    };
    $("#reviewList").addEventListener(
      "toggle",
      (e) => {
        const details = e.target;
        if (!details.matches("[data-review-comments]") || !details.isConnected)
          return;
        const reviewId = Number(details.dataset.reviewComments);
        if (details.open) {
          expanded.add(reviewId);
          showComments(details);
        } else expanded.delete(reviewId);
      },
      true,
    );
    $("#reviewList").addEventListener("click", (e) => {
      const retry = e.target.closest("[data-retry-comments]");
      if (retry) {
        retry.disabled = true;
        showComments(retry.closest("[data-review-comments]"));
      }
    });
    ReviewComments.bind($("#reviewList"), loadComments);
    const render = () => {
      const term = $("#reviewSearch").value.toLowerCase().trim(),
        rating = $("#ratingFilter").value,
        sort = $("#reviewSort").value;
      const rows = mine.filter(
        (r) =>
          (!rating || r.rating === Number(rating)) &&
          `${productName(r.productId)} ${r.reviewText}`
            .toLowerCase()
            .includes(term),
      );
      rows.sort((a, b) =>
        sort === "rating"
          ? b.rating - a.rating
          : sort === "oldest"
            ? new Date(a.createdAt) - new Date(b.createdAt)
            : new Date(b.updatedAt) - new Date(a.updatedAt),
      );
      $("#reviewCount").textContent =
        `${rows.length} review${rows.length === 1 ? "" : "s"}${term || rating ? " matching your filters" : ""}`;
      $("#reviewList").innerHTML = rows.length
        ? rows
            .map(
              (r) =>
                `<article class="review-card"><div class="review-card-top"><div class="my-review-header"><div class="mini-product">${Site.bottle(r.productId - 1, productName(r.productId))}</div><div><h2><a href="/product/retrieve/?id=${r.productId}">${esc(productName(r.productId))}</a></h2><p>${esc(product(r.productId)?.productType || "Product review")}</p></div></div>${Site.stars(r.rating)}</div><p class="review-card-text">${esc(r.reviewText)}</p><div class="review-card-footer"><span>Last updated: ${Site.dateTime(r.updatedAt)}</span><div class="review-buttons"><a href="/review/update/?id=${r.id}" class="button button-small">${Site.icon("pen")}Edit review</a><a href="/review/delete/?id=${r.id}" class="button button-small danger-text">${Site.icon("trash")}Delete</a></div></div>${discussionMarkup(r)}</article>`,
            )
            .join("")
        : Site.empty(
            mine.length ? "No reviews match." : "No reviews yet.",
            mine.length
              ? "Try another search or rating filter."
              : "Write a review to share your experience with a product.",
            null,
          );
    };
    $("#reviewSearch").addEventListener("input", render);
    $("#ratingFilter").addEventListener("change", render);
    $("#reviewSort").addEventListener("change", render);
    render();
  }
  function editor(kind) {
    const query = new URLSearchParams(location.search),
      form = $("#reviewForm"),
      updating = kind === "update";
    const selector = updating ? $("#reviewSelect") : $("#productSelect");
    if (updating) {
      selector.innerHTML =
        '<option value="">Choose a review</option>' +
        mine
          .map(
            (r) =>
              `<option value="${r.id}">${esc(productName(r.productId))}</option>`,
          )
          .join("");
      if (!mine.length) {
        $("#reviewLayout").innerHTML = Site.empty(
          "No reviews to update.",
          "Write your first review, then you can edit it here.",
          "/review/create/",
          "Write a review",
        );
        return;
      }
    } else {
      if (!reviewable.length) {
        $("#reviewLayout").innerHTML = Site.empty(
          "No eligible products to review.",
          "Only products from completed orders that you have not already reviewed are available.",
          "/review/retrieve/all/",
          "View my reviews",
        );
        return;
      }
      selector.innerHTML =
        '<option value="">Choose a purchased product</option>' +
        reviewable
          .map(
            (p) => '<option value="' + p.id + '">' + esc(p.name) + "</option>",
          )
          .join("");
    }
    const setRating = (rating) => {
      form.querySelectorAll('[name="rating"]').forEach((input) => {
        input.checked = Number(input.value) === Number(rating);
        input
          .closest("label")
          .classList.toggle("filled", Number(input.value) <= Number(rating));
      });
      $("#ratingCaption").textContent = [
        "Choose a rating",
        "Not for me",
        "Could be better",
        "It’s good",
        "Really good",
        "Love it",
      ][Number(rating) || 0];
    };
    const counter = () =>
      ($("#reviewCounter").textContent =
        `${$("#reviewText").value.length.toLocaleString()} / 2,000`);
    const select = () => {
      const review = updating
        ? mine.find((r) => r.id === Number(selector.value))
        : null;
      const id = updating ? review?.productId : Number(selector.value);
      $("#selectedProduct").innerHTML = productSummary(id);
      $("#selectedProduct").hidden = !product(id);
      if (updating) {
        $("#reviewText").value = review?.reviewText || "";
        setRating(review?.rating || 0);
        counter();
      }
      Site.message($("#formMessage"), "");
    };
    selector.addEventListener("change", select);
    form
      .querySelectorAll('[name="rating"]')
      .forEach((input) =>
        input.addEventListener("change", () => setRating(input.value)),
      );
    $("#reviewText").addEventListener("input", counter);
    const selected = updating ? query.get("id") : query.get("productId");
    if (selected) {
      selector.value = selected;
      if (!selector.value)
        Site.message(
          $("#formMessage"),
          updating
            ? "That review is unavailable. Choose one of your reviews."
            : "Choose a product from your completed orders that you have not already reviewed.",
          "error",
        );
      else select();
    }
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const button = $("#reviewSubmit");
      Site.message($("#formMessage"), "");
      Site.busy(button, true);
      const body = {
        productId: Number(selector.value),
        rating: Number(new FormData(form).get("rating")),
        reviewText: $("#reviewText").value,
      };
      try {
        await Site.api(
          updating
            ? "/api/review/update/" + Number(selector.value)
            : "/api/review/create",
          { method: updating ? "PUT" : "POST", body: JSON.stringify(body) },
        );
        location.assign(
          "/review/retrieve/all/?" + (updating ? "updated" : "created") + "=1",
        );
      } catch (error) {
        Site.message($("#formMessage"), error.message, "error");
      } finally {
        Site.busy(button, false);
      }
    });
  }
  async function remove() {
    const id = Number(new URLSearchParams(location.search).get("id")),
      review = mine.find((r) => r.id === id);
    if (!review) {
      $("#deleteContent").innerHTML = Site.empty(
        "Choose a review first.",
        "Open My reviews and select Delete on the review you want to remove.",
        "/review/retrieve/all/",
        "Go to My reviews",
      );
      return;
    }
    const data = await Site.api("/api/comment/retrieve/" + id);
    const count = data.comments.filter(
      (comment) => !comment.deletedAt && !comment.isDeleted,
    ).length;
    $("#deleteContent").innerHTML =
      `<p>Deleting this review will also remove its <strong>${count} comment${count === 1 ? "" : "s"}</strong> and replies. This action cannot be undone.</p><div class="delete-summary">${productSummary(review.productId)}<div style="margin-top:18px">${Site.stars(review.rating)}</div><p class="review-card-text">${esc(review.reviewText)}</p><small class="muted">Last updated: ${Site.dateTime(review.updatedAt)}</small></div><form id="deleteReviewForm"><label class="checkbox-label"><input id="confirmDeletion" type="checkbox" required><span>I understand that this review and its comments will be removed.</span></label><div id="deleteMessage" hidden></div><div class="form-actions"><a class="button secondary-action" href="/review/retrieve/all/">Keep my review</a><button id="deleteReviewBtn" class="button button-danger" type="submit" disabled>Delete review</button></div></form>`;
    $("#confirmDeletion").addEventListener(
      "change",
      (e) => ($("#deleteReviewBtn").disabled = !e.target.checked),
    );
    $("#deleteReviewForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!e.target.reportValidity()) return;
      const button = $("#deleteReviewBtn"),
        checkbox = $("#confirmDeletion");
      checkbox.disabled = true;
      Site.busy(button, true, "Deleting…");
      try {
        await Site.api("/api/review/delete/" + id, { method: "DELETE" });
        location.assign("/review/retrieve/all/?deleted=1");
      } catch (error) {
        Site.message($("#deleteMessage"), error.message, "error");
      } finally {
        checkbox.disabled = false;
        Site.busy(button, false);
      }
    });
  }
  return { init };
})();
