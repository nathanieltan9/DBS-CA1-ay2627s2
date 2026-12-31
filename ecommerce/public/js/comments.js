/* Shared review discussions for the product and My Reviews pages. */
window.ReviewComments = (() => {
  const $ = Site.$,
    esc = Site.escape;
  function visible(comments = []) {
    const byId = new Map(comments.map((comment) => [comment.id, comment]));
    return comments
      .filter((comment) => !comment.deletedAt && !comment.isDeleted)
      .map((comment) => {
        let parentId = comment.parentCommentId;
        const visited = new Set([comment.id]);
        while (parentId !== null) {
          const parent = byId.get(parentId);
          if (!parent || visited.has(parentId)) {
            parentId = null;
            break;
          }
          if (!parent.deletedAt && !parent.isDeleted) break;
          visited.add(parentId);
          parentId = parent.parentCommentId;
        }
        return { ...comment, parentCommentId: parentId };
      });
  }
  function markup(review) {
    const comments = visible(review.comments),
      own = review.memberId === Site.user().id;
    return `<section class="comment-section" data-review-discussion="${review.id}" aria-label="Comments on ${esc(review.memberUsername)}'s review"><h3>${comments.length} comment${comments.length === 1 ? "" : "s"}</h3>${comments.length ? commentsMarkup(review, comments) : '<p class="comment-author-note">No comments yet.</p>'}${own ? "" : commentForm(review.id, null)}</section>`;
  }
  function commentForm(reviewId, parentId) {
    const key = parentId === null ? `comment-${reviewId}` : `reply-${parentId}`;
    return `<form class="comment-form" data-comment-review="${reviewId}"${parentId !== null ? ` data-comment-parent="${parentId}"` : ""}><label class="reply-label" for="${key}">${parentId === null ? "Add your thoughts" : "Your reply"}</label><textarea id="${key}" name="text" placeholder="Keep the conversation thoughtful…" maxlength="1000" required></textarea><div class="comment-form-footer"><small class="comment-counter">0 / 1,000</small>${parentId !== null ? '<button class="text-button" type="button" data-cancel-reply>Cancel</button>' : ""}<button class="button button-primary button-small" type="submit">${parentId === null ? "Post comment" : "Post reply"}</button></div><div class="comment-error" data-comment-error hidden></div></form>`;
  }
  function editForm(reviewId, comment) {
    return `<div id="edit-box-${comment.id}" class="comment-editor" hidden><form class="comment-form" data-comment-review="${reviewId}" data-comment-edit="${comment.id}"><label class="reply-label" for="edit-comment-${comment.id}">Edit your ${comment.parentCommentId === null ? "comment" : "reply"}</label><textarea id="edit-comment-${comment.id}" name="text" maxlength="1000" required>${esc(comment.commentText)}</textarea><div class="comment-form-footer"><small class="comment-counter">${comment.commentText.length.toLocaleString()} / 1,000</small><button class="text-button" type="button" data-cancel-edit="${comment.id}">Cancel</button><button class="button button-primary button-small" type="submit">Save changes</button></div><div class="comment-error" data-comment-error hidden></div></form></div>`;
  }
  function commentsMarkup(review, comments) {
    const children = new Map(),
      visited = new Set(),
      output = [];
    comments.forEach((c) => {
      const key = c.parentCommentId;
      if (!children.has(key)) children.set(key, []);
      children.get(key).push(c);
    });
    const stack = (children.get(null) || [])
      .slice()
      .reverse()
      .map((c) => ({ c, depth: 0 }));
    while (stack.length) {
      const { c, depth } = stack.pop();
      if (visited.has(c.id)) continue;
      visited.add(c.id);
      const own = c.memberId === Site.user().id,
        mayReply = !(review.memberId === Site.user().id && own);
      output.push(
        `<article class="comment" style="--depth:${Math.min(depth, 3)}" id="comment-item-${c.id}"><div class="comment-header">${Site.avatar(c.memberUsername)}<strong>${esc(c.memberUsername)}</strong>${c.memberId === review.memberId ? '<span class="badge badge-teal">Author</span>' : ""}<time datetime="${esc(c.createdAt)}">${Site.date(c.createdAt)}</time></div><p class="comment-text">${esc(c.commentText)}</p><div class="comment-actions">${mayReply ? `<button type="button" class="text-button" data-reply="${c.id}">Reply</button>` : ""}${own ? `<button type="button" class="text-button" data-edit-comment="${c.id}">Edit</button><button type="button" class="text-button danger-text" data-delete-comment="${c.id}">Delete</button>` : ""}</div>${own ? editForm(review.id, c) : ""}${mayReply ? `<div id="reply-box-${c.id}" hidden>${commentForm(review.id, c.id)}</div>` : ""}</article>`,
      );
      (children.get(c.id) || [])
        .slice()
        .reverse()
        .forEach((child) => stack.push({ c: child, depth: depth + 1 }));
    }
    return output.join("");
  }
  function bind(container, refresh) {
    let pendingComment = null;
    function toggleEditor(commentId, open) {
      const item = $("#comment-item-" + commentId, container),
        editor = $("#edit-box-" + commentId, container);
      const form = $("form", editor);
      form.reset();
      $(".comment-counter", form).textContent =
        form.elements.text.value.length.toLocaleString() + " / 1,000";
      Site.message($("[data-comment-error]", form), "");
      editor.hidden = !open;
      $(".comment-text", item).hidden = open;
      $(".comment-actions", item).hidden = open;
      if (open) {
        const replyBox = $("#reply-box-" + commentId, item);
        if (replyBox) replyBox.hidden = true;
        form.elements.text.focus();
      } else $("[data-edit-comment]", item).focus();
    }
    container.addEventListener("click", (e) => {
      const edit = e.target.closest("[data-edit-comment]");
      if (edit) toggleEditor(edit.dataset.editComment, true);
      const cancelEdit = e.target.closest("[data-cancel-edit]");
      if (cancelEdit) toggleEditor(cancelEdit.dataset.cancelEdit, false);
      const reply = e.target.closest("[data-reply]");
      if (reply) {
        const box = $(`#reply-box-${reply.dataset.reply}`, container);
        box.hidden = !box.hidden;
        reply.setAttribute("aria-expanded", String(!box.hidden));
        if (!box.hidden) $("textarea", box).focus();
      }
      const cancel = e.target.closest("[data-cancel-reply]");
      if (cancel) cancel.closest('[id^="reply-box-"]').hidden = true;
      const remove = e.target.closest("[data-delete-comment]");
      if (remove) {
        pendingComment = {
          id: Number(remove.dataset.deleteComment),
          reviewId: Number(
            remove.closest("[data-review-discussion]").dataset.reviewDiscussion,
          ),
        };
        Site.message($("#commentDeleteMessage"), "");
        $("#commentDeleteDialog").showModal();
      }
    });
    container.addEventListener("input", (e) => {
      if (e.target.matches(".comment-form textarea"))
        e.target.closest("form").querySelector(".comment-counter").textContent =
          `${e.target.value.length.toLocaleString()} / 1,000`;
    });
    container.addEventListener("submit", async (e) => {
      const form = e.target.closest("[data-comment-review]");
      if (!form) return;
      e.preventDefault();
      if (!form.reportValidity()) return;
      const button = form.querySelector('button[type="submit"]'),
        editing = Boolean(form.dataset.commentEdit);
      const cancel = form.querySelector("[data-cancel-edit]");
      Site.message($("[data-comment-error]", form), "");
      Site.busy(button, true, editing ? "Saving…" : "Posting…");
      if (cancel) cancel.disabled = true;
      try {
        await Site.api(
          editing
            ? "/api/comment/update/" + Number(form.dataset.commentEdit)
            : "/api/comment/create",
          {
            method: editing ? "PUT" : "POST",
            body: JSON.stringify(
              editing
                ? { commentText: form.elements.text.value }
                : {
                    reviewId: Number(form.dataset.commentReview),
                    commentText: form.elements.text.value,
                    parentCommentId: form.dataset.commentParent
                      ? Number(form.dataset.commentParent)
                      : null,
                  },
            ),
          },
        );
      } catch (error) {
        Site.message($("[data-comment-error]", form), error.message, "error");
        Site.busy(button, false);
        if (cancel) cancel.disabled = false;
        return;
      }
      if (!editing) form.reset();
      Site.toast(editing ? "Comment updated." : "Comment saved.");
      try {
        await refresh(Number(form.dataset.commentReview));
      } catch (error) {
        Site.message(
          $("[data-comment-error]", form),
          "Comment saved. Reload the page to load the latest discussion.",
          "error",
        );
      } finally {
        Site.busy(button, false);
        if (cancel) cancel.disabled = false;
      }
    });
    $("#cancelCommentDelete").addEventListener("click", () =>
      $("#commentDeleteDialog").close(),
    );
    $("#confirmCommentDelete").addEventListener("click", async () => {
      const button = $("#confirmCommentDelete"),
        cancel = $("#cancelCommentDelete");
      Site.message($("#commentDeleteMessage"), "");
      Site.busy(button, true, "Deleting…");
      cancel.disabled = true;
      try {
        await Site.api("/api/comment/delete/" + pendingComment.id, {
          method: "DELETE",
        });
      } catch (error) {
        Site.message($("#commentDeleteMessage"), error.message, "error");
        Site.busy(button, false);
        cancel.disabled = false;
        return;
      }
      $("#commentDeleteDialog").close();
      Site.toast("Comment deleted.");
      try {
        await refresh(pendingComment.reviewId);
      } catch (error) {
        Site.toast(
          "Comment deleted. Reload the page to load the latest discussion.",
        );
      } finally {
        Site.busy(button, false);
        cancel.disabled = false;
      }
    });
  }
  return { markup, bind, visible };
})();
