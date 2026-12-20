document.addEventListener('DOMContentLoaded', async () => {
  if (!Site.requireSession()) return;
  const $=Site.$, esc=Site.escape, params=new URLSearchParams(location.search);
  const rawId=params.get('id'), detail=rawId!==null;
  let allProducts=[], currentProduct, productReviews=[], canReview=false, reviewSort='recent', pendingComment=null;
  $('#catalogView').hidden=detail; $('#detailView').hidden=!detail;
  if (detail) $('#detailContent').innerHTML='<div class="skeleton" style="height:400px" aria-label="Loading product"></div>';
  try {
    allProducts=await Site.products();
    if (detail) {
      const id=Number(rawId); currentProduct=allProducts.find(p => p.id===id);
      if (!Number.isInteger(id) || id<=0 || !currentProduct) {$('#detailContent').innerHTML=Site.empty('Product not found.','The product may be unavailable. Explore the collection to find something else.'); return;}
      const detailData=await Site.api('/api/product/retrieve/'+id); productReviews=detailData.reviews; canReview=detailData.canReview===true;
      renderDetail();
    } else {
      $('#categoryFilter').innerHTML='<option value="">All categories</option>'+[...new Set(allProducts.map(p => p.productType))].sort().map(type => `<option value="${esc(type)}">${esc(type)}</option>`).join('');
      $('#searchInput').addEventListener('input',filterProducts);
      $('#categoryFilter').addEventListener('change',filterProducts);
      $('#sortFilter').addEventListener('change',filterProducts);
      $('#clearFilters').addEventListener('click',() => {$('#searchInput').value=''; $('#categoryFilter').value=''; $('#sortFilter').value='default'; filterProducts();});
      filterProducts();
    }
  } catch (error) {
    if (detail) $('#detailContent').innerHTML=Site.empty('We could not load this product.',error.message,location.pathname+location.search,'Try again');
    else {$('#productGrid').innerHTML=''; $('#productGrid').setAttribute('aria-busy','false'); $('#productCount').textContent='Collection unavailable'; Site.message($('#message'),error.message,'error'); $('#catalogEmpty').hidden=false; $('#catalogEmpty').innerHTML=Site.empty('Let’s try that again.','Check that the server is running, then reload the collection.','/product/retrieve/','Reload collection');}
  }
  function filterProducts() {
    const search = document.getElementById("searchInput").value.toLowerCase();
    const category = document.getElementById("categoryFilter").value;
    const sort = document.getElementById("sortFilter").value;
  
    let filtered = allProducts.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(search) ||
        (p.description && p.description.toLowerCase().includes(search));
      const matchCategory = !category || p.productType === category;
      return matchSearch && matchCategory;
    });
  
    if (sort === "price-asc") filtered.sort((a, b) => a.unitPrice - b.unitPrice);
    else if (sort === "price-desc") filtered.sort((a, b) => b.unitPrice - a.unitPrice);
    else if (sort === "name-asc") filtered.sort((a, b) => a.name.localeCompare(b.name));
  
    renderProducts(filtered);
  }

  function renderProducts(products) {
    $('#productCount').textContent=`Showing ${products.length} of ${allProducts.length} products`;
    $('#productGrid').setAttribute('aria-busy','false');
    $('#productGrid').innerHTML=products.map(p => `<article class="product-card"><a class="product-visual tint-${p.id%6}" href="/product/retrieve/?id=${p.id}" aria-label="View ${esc(p.name)}"><span class="badge">${esc(p.productType)}</span>${Site.bottle(p.id-1,p.name)}</a><div class="product-content"><h3><a href="/product/retrieve/?id=${p.id}">${esc(p.name)}</a></h3><p class="product-description">${esc(p.description || 'An everyday essential from HydroMax.')}</p><div class="product-bottom"><span class="product-price">${Site.money(p.unitPrice)}</span><a class="button button-small" href="/product/retrieve/?id=${p.id}" aria-label="View details for ${esc(p.name)}">View details</a></div></div></article>`).join('');
    $('#catalogEmpty').hidden=products.length>0;
    $('#catalogEmpty').innerHTML=products.length?'':Site.empty('No products found.','Try another search or clear your filters.',null);
  }
  function renderDetail() {
    const p=currentProduct;
    const ownReview=productReviews.find(review => review.memberId===Site.user().id);
    const reviewAction=ownReview
      ? '<a class="button button-primary" href="/review/update/?id='+ownReview.id+'">'+Site.icon('pen')+'Edit your review</a>'
      : canReview
        ? '<a class="button button-primary" href="/review/create/?productId='+p.id+'">'+Site.icon('pen')+'Write a review</a>'
        : '<button class="button button-primary" type="button" disabled>Write a review</button><p class="field-help">Available after a completed purchase.</p>';
    document.title=`${p.name} | HydroMax`; $('#detailBreadcrumb').textContent=p.name;
    $('#detailContent').innerHTML=`<section class="product-detail" aria-labelledby="productTitle"><div class="detail-visual"><span class="badge">${esc(p.productType)}</span>${Site.bottle(p.id-1,p.name)}</div><div class="detail-copy"><h1 id="productTitle">${esc(p.name)}</h1><p class="detail-price">${Site.money(p.unitPrice)}</p><p class="detail-description">${esc(p.description || 'Thoughtfully designed for your everyday.')}</p><dl class="detail-facts"><div><dt>Collection</dt><dd>${esc(p.productType)}</dd></div><div><dt>Made in</dt><dd>${esc(p.country || 'Not specified')}</dd></div><div><dt>Availability</dt><dd>${p.stockQuantity>0?`${p.stockQuantity} in stock`:'Currently out of stock'}</dd></div><div><dt>Manufactured</dt><dd>${p.manufacturedOn?Site.date(p.manufacturedOn):'Not specified'}</dd></div></dl><div class="detail-actions">${reviewAction}</div></div></section><section id="productReviews" class="detail-reviews" aria-labelledby="reviewsTitle"><div class="section-heading"><div><h2 id="reviewsTitle">Product reviews</h2><div id="productReviewSummary" class="review-summary-line"></div></div><select id="productReviewSort" aria-label="Sort product reviews" style="max-width:190px"><option value="recent">Most recent</option><option value="rating">Highest rated</option></select></div><div id="productReviewList" class="review-list"></div></section>`;
    $('#productReviewSort').addEventListener('change',e => {reviewSort=e.target.value; renderReviews();}); renderReviews();
  }
  async function refreshReviews() {
    productReviews=(await Site.api('/api/product/retrieve/'+currentProduct.id)).reviews;
    renderReviews();
  }
  function renderReviews() {
    const reviews=productReviews.slice();
    reviews.sort((a,b) => reviewSort==='rating'? b.rating-a.rating || new Date(b.updatedAt)-new Date(a.updatedAt):new Date(b.updatedAt)-new Date(a.updatedAt));
    const average=reviews.length?(reviews.reduce((n,r) => n+r.rating,0)/reviews.length):0;
    $('#productReviewSummary').innerHTML=reviews.length?`<strong>${average.toFixed(1)}</strong>${Site.stars(Math.round(average))}<span>${reviews.length} review${reviews.length===1?'':'s'}</span>`:'<span>No reviews yet. Be the first to share.</span>';
    $('#productReviewList').innerHTML=reviews.length?reviews.map(r => {
      const own=r.memberId===Site.user().id, comments=r.comments || [];
      return `<article class="review-card" id="review-${r.id}"><div class="review-card-top"><div class="review-author">${Site.avatar(r.memberUsername)}<div><strong>${esc(r.memberUsername)} ${own?'<span class="badge badge-teal">Your review</span>':''}</strong><small>Last updated: ${Site.dateTime(r.updatedAt)}</small></div></div>${Site.stars(r.rating)}</div><p class="review-card-text">${esc(r.reviewText)}</p>${own?`<div class="review-buttons"><a class="text-button" href="/review/update/?id=${r.id}">Edit your review</a></div>`:''}<section class="comment-section" aria-label="Comments on ${esc(r.memberUsername)}'s review"><h3>${comments.length} comment${comments.length===1?'':'s'} · Join the conversation</h3>${commentsMarkup(r,comments)}${own?'<p class="comment-author-note">This is your review. You can reply to comments from other members.</p>':commentForm(r.id,null)}</section></article>`;
    }).join(''):Site.empty('No reviews yet.',canReview?'Share your experience with this product.':'Members can review this product after a completed purchase.',canReview?`/review/create/?productId=${currentProduct.id}`:null,'Write a review');
  }
  function commentForm(reviewId,parentId) {
    const key=parentId===null?`comment-${reviewId}`:`reply-${parentId}`;
    return `<form class="comment-form" data-comment-review="${reviewId}"${parentId!==null?` data-comment-parent="${parentId}"`:''}><label class="reply-label" for="${key}">${parentId===null?'Add your thoughts':'Your reply'}</label><textarea id="${key}" name="text" placeholder="Keep the conversation thoughtful…" maxlength="1000" required></textarea><div class="comment-form-footer"><small class="comment-counter">0 / 1,000</small>${parentId!==null?'<button class="text-button" type="button" data-cancel-reply>Cancel</button>':''}<button class="button button-primary button-small" type="submit">${parentId===null?'Post comment':'Post reply'}</button></div><div class="comment-error" hidden></div></form>`;
  }
  function commentsMarkup(review,comments) {
    const children=new Map(), visited=new Set(), output=[];
    comments.forEach(c => {const key=c.parentCommentId; if(!children.has(key))children.set(key,[]);children.get(key).push(c);});
    const stack=(children.get(null)||[]).slice().reverse().map(c => ({c,depth:0}));
    while(stack.length) {
      const {c,depth}=stack.pop(); if(visited.has(c.id))continue; visited.add(c.id);
      const own=c.memberId===Site.user().id, mayReply=!c.deletedAt && !(review.memberId===Site.user().id && own);
      output.push(`<article class="comment" style="--depth:${Math.min(depth,3)}" id="comment-item-${c.id}"><div class="comment-header">${Site.avatar(c.memberUsername)}<strong>${esc(c.memberUsername)}</strong>${c.memberId===review.memberId?'<span class="badge badge-teal">Author</span>':''}<time datetime="${esc(c.createdAt)}">${Site.date(c.createdAt)}</time></div><p class="comment-text${c.deletedAt?' deleted-comment':''}">${c.deletedAt?'Comment deleted':esc(c.commentText)}</p><div class="comment-actions">${mayReply?`<button type="button" class="text-button" data-reply="${c.id}">Reply</button>`:''}${own && !c.deletedAt?`<button type="button" class="text-button danger-text" data-delete-comment="${c.id}">Delete</button>`:''}</div>${mayReply?`<div id="reply-box-${c.id}" hidden>${commentForm(review.id,c.id)}</div>`:''}</article>`);
      (children.get(c.id)||[]).slice().reverse().forEach(child => stack.push({c:child,depth:depth+1}));
    }
    return output.join('');
  }
  $('#detailContent').addEventListener('click',e => {
    const reply=e.target.closest('[data-reply]'); if(reply){const box=$(`#reply-box-${reply.dataset.reply}`);box.hidden=!box.hidden;reply.setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)$('textarea',box).focus();}
    const cancel=e.target.closest('[data-cancel-reply]'); if(cancel)cancel.closest('[id^="reply-box-"]').hidden=true;
    const remove=e.target.closest('[data-delete-comment]'); if(remove){pendingComment=Number(remove.dataset.deleteComment);Site.message($('#commentDeleteMessage'),'');$('#commentDeleteDialog').showModal();}
  });
  $('#detailContent').addEventListener('input',e => {if(e.target.matches('.comment-form textarea'))e.target.closest('form').querySelector('.comment-counter').textContent=`${e.target.value.length.toLocaleString()} / 1,000`;});
  $('#detailContent').addEventListener('submit',async e => {
    const form=e.target.closest('[data-comment-review]'); if(!form)return;
    e.preventDefault(); if(!form.reportValidity())return;
    const button=form.querySelector('button[type="submit"]');
    Site.message($('.comment-error',form),''); Site.busy(button,true,'Posting…');
    try {
      await Site.api('/api/comment/create',{method:'POST',body:JSON.stringify({
        reviewId:Number(form.dataset.commentReview),commentText:form.elements.text.value,
        parentCommentId:form.dataset.commentParent?Number(form.dataset.commentParent):null
      })});
    } catch(error){Site.message($('.comment-error',form),error.message,'error');Site.busy(button,false);return;}
    form.reset(); Site.toast('Comment saved.');
    try {await refreshReviews();}
    catch(error){Site.message($('.comment-error',form),'Comment saved. Reload the page to load the latest discussion.','error');}
    finally {Site.busy(button,false);}
  });
  $('#cancelCommentDelete').addEventListener('click',() => $('#commentDeleteDialog').close());
  $('#confirmCommentDelete').addEventListener('click',async () => {
    const button=$('#confirmCommentDelete'), cancel=$('#cancelCommentDelete');
    Site.message($('#commentDeleteMessage'),''); Site.busy(button,true,'Deleting…'); cancel.disabled=true;
    try {await Site.api('/api/comment/delete/'+pendingComment,{method:'DELETE'});}
    catch(error){Site.message($('#commentDeleteMessage'),error.message,'error');Site.busy(button,false);cancel.disabled=false;return;}
    $('#commentDeleteDialog').close(); Site.toast('Comment deleted. Replies were kept.');
    try {await refreshReviews();}
    catch(error){Site.toast('Comment deleted. Reload the page to load the latest discussion.');}
    finally {Site.busy(button,false);cancel.disabled=false;}
  });
});
