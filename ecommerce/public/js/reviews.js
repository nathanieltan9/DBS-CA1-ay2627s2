/* Browser-only review UI. Swap Preview adapter calls for APIs at integration. */
window.ReviewPages = (() => {
  const $=Site.$, esc=Site.escape;
  let products=[];
  const product=id => products.find(p => p.id===Number(id));
  const productName=id => product(id)?.name || 'Unavailable product';
  function productSummary(id) {const p=product(id);return p?`<div class="selected-product"><div class="mini-product">${Site.bottle(p.id-1,p.name)}</div><div><h3>${esc(p.name)}</h3><p>${esc(p.productType)} · ${Site.money(p.unitPrice)}</p></div></div>`:'';}
  async function init(kind) {
    try {products=await Site.products(); if(kind==='reviews')list();else if(kind==='delete')remove();else editor(kind);}
    catch(error){const target=$('#pageError') || $('#message') || $('#deleteContent');Site.message(target,`${error.message} Reload the page to try again.`,'error');if($('#reviewLayout'))$('#reviewLayout').hidden=true;if($('#reviewCount'))$('#reviewCount').textContent='Reviews could not be loaded.';}
  }
  function list() {
    const query=new URLSearchParams(location.search);
    if(query.has('created'))Site.message($('#message'),'Your review was published.','success');
    if(query.has('updated'))Site.message($('#message'),'Your review was updated.','success');
    if(query.has('deleted'))Site.message($('#message'),'Your review and its comments were deleted.','success');
    const mine=Preview.mine();
    const render=() => {
      const term=$('#reviewSearch').value.toLowerCase().trim(), rating=$('#ratingFilter').value, sort=$('#reviewSort').value;
      const rows=Preview.mine().filter(r => (!rating || r.rating===Number(rating)) && `${productName(r.product_id)} ${r.review_text}`.toLowerCase().includes(term));
      rows.sort((a,b) => sort==='rating'?b.rating-a.rating:sort==='oldest'?new Date(a.created_at)-new Date(b.created_at):new Date(b.updated_at)-new Date(a.updated_at));
      $('#reviewCount').textContent=`${rows.length} review${rows.length===1?'':'s'}${term || rating?' matching your filters':''}`;
      $('#reviewList').innerHTML=rows.length?rows.map(r => `<article class="review-card"><div class="review-card-top"><div class="my-review-header"><div class="mini-product">${Site.bottle(r.product_id-1,productName(r.product_id))}</div><div><h2><a href="/product/retrieve/?id=${r.product_id}">${esc(productName(r.product_id))}</a></h2><p>${esc(product(r.product_id)?.productType || 'Product review')}</p></div></div>${Site.stars(r.rating)}</div><p class="review-card-text">${esc(r.review_text)}</p><div class="review-card-footer"><span>Last updated: ${Site.dateTime(r.updated_at)}</span><div class="review-buttons"><a href="/review/update/?id=${r.id}" class="button button-small">${Site.icon('pen')}Edit review</a><a href="/review/delete/?id=${r.id}" class="button button-small danger-text">${Site.icon('trash')}Delete</a></div></div></article>`).join(''):Site.empty(mine.length?'No reviews match.':'No reviews yet.',mine.length?'Try another search or rating filter.':'Write a review to share your experience with a product.',mine.length?null:'/review/create/','Write your first review');
    };
    $('#reviewSearch').addEventListener('input',render);$('#ratingFilter').addEventListener('change',render);$('#reviewSort').addEventListener('change',render);render();
  }
  function editor(kind) {
    const query=new URLSearchParams(location.search), form=$('#reviewForm'), updating=kind==='update';
    const selector=updating?$('#reviewSelect'):$('#productSelect');
    if(updating) {
      selector.innerHTML='<option value="">Choose a review</option>'+Preview.mine().map(r => `<option value="${r.id}">${esc(productName(r.product_id))}</option>`).join('');
      if(!Preview.mine().length){$('#reviewLayout').innerHTML=Site.empty('No reviews to update.','Write your first review, then you can edit it here.','/review/create/','Write a review');return;}
    } else selector.innerHTML='<option value="">Choose a product</option>'+products.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    const setRating=rating => {form.querySelectorAll('[name="rating"]').forEach(input => {input.checked=Number(input.value)===Number(rating);input.closest('label').classList.toggle('filled',Number(input.value)<=Number(rating));});$('#ratingCaption').textContent=['Choose a rating','Not for me','Could be better','It’s good','Really good','Love it'][Number(rating)||0];};
    const counter=() => $('#reviewCounter').textContent=`${$('#reviewText').value.length.toLocaleString()} / 2,000`;
    const select=() => {
      const review=updating?Preview.mine().find(r => r.id===Number(selector.value)):null;
      const id=updating?review?.product_id:Number(selector.value);
      $('#selectedProduct').innerHTML=productSummary(id);$('#selectedProduct').hidden=!product(id);
      if(updating){$('#reviewText').value=review?.review_text || '';setRating(review?.rating || 0);counter();}
      Site.message($('#formMessage'),'');
    };
    selector.addEventListener('change',select);
    form.querySelectorAll('[name="rating"]').forEach(input => input.addEventListener('change',() => setRating(input.value)));
    $('#reviewText').addEventListener('input',counter);
    const selected=updating?query.get('id'):query.get('productId');
    if(selected) {selector.value=selected;if(!selector.value)Site.message($('#formMessage'),updating?'That review is unavailable. Choose one of your reviews.':'That product is unavailable. Choose another product.','error');else select();}
    form.addEventListener('submit',e => {e.preventDefault();if(!form.reportValidity())return;
      try {Preview.saveReview({id:updating?Number(selector.value):undefined,product_id:updating?Preview.mine().find(r => r.id===Number(selector.value))?.product_id:Number(selector.value),rating:Number(new FormData(form).get('rating')),review_text:$('#reviewText').value});location.assign(`/review/retrieve/all/?${updating?'updated':'created'}=1`);}
      catch(error){Site.message($('#formMessage'),error.message,'error');}
    });
  }
  function remove() {
    const id=Number(new URLSearchParams(location.search).get('id')), review=Preview.mine().find(r => r.id===id);
    if(!review){$('#deleteContent').innerHTML=Site.empty('Choose a review first.','Open My reviews and select Delete on the review you want to remove.','/review/retrieve/all/','Go to My reviews');return;}
    const count=Preview.read().comments.filter(c => c.review_id===id).length;
    $('#deleteContent').innerHTML=`<p>Deleting this review will also remove its <strong>${count} comment${count===1?'':'s'}</strong> and replies. This action cannot be undone.</p><div class="delete-summary">${productSummary(review.product_id)}<div style="margin-top:18px">${Site.stars(review.rating)}</div><p class="review-card-text">${esc(review.review_text)}</p><small class="muted">Last updated: ${Site.dateTime(review.updated_at)}</small></div><form id="deleteReviewForm"><label class="checkbox-label"><input id="confirmDeletion" type="checkbox" required><span>I understand that this review and its comments will be removed.</span></label><div id="deleteMessage" hidden></div><div class="form-actions"><a class="button secondary-action" href="/review/retrieve/all/">Keep my review</a><button id="deleteReviewBtn" class="button button-danger" type="submit" disabled>Delete review</button></div></form>`;
    $('#confirmDeletion').addEventListener('change',e => $('#deleteReviewBtn').disabled=!e.target.checked);
    $('#deleteReviewForm').addEventListener('submit',e => {e.preventDefault();if(!e.target.reportValidity())return;try{Preview.deleteReview(id);location.assign('/review/retrieve/all/?deleted=1');}catch(error){Site.message($('#deleteMessage'),error.message,'error');}});
  }
  return {init};
})();
