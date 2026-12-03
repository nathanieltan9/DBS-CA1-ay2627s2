/* FRONTEND-ONLY ADAPTER. Replace calls to this adapter with APIs during backend
   integration. It never writes to PostgreSQL or sends review/comment mutations. */
window.Preview = (() => {
  const key = () => `hydromax.frontend-preview.v1.${Site.user().id}`;
  const ago = days => new Date(Date.now()-days*86400000).toISOString();
  function initial() {
    const me=Site.user(), other=me.id+10000, third=me.id+10001;
    return {
      reviews:[
        {id:101,member_id:me.id,member_username:me.name,product_id:1,rating:5,review_text:'My new everyday essential. The size is just right for my bag, and the brushed finish feels really well made.',created_at:ago(12),updated_at:ago(2)},
        {id:102,member_id:me.id,member_username:me.name,product_id:2,rating:4,review_text:'A great companion for long days on campus. A little larger than expected, but very comfortable to carry.',created_at:ago(18),updated_at:ago(8)},
        {id:103,member_id:other,member_username:'jane.taylor',product_id:1,rating:4,review_text:'Simple, sturdy, and easy to clean. I would love to see a few more colours in this size.',created_at:ago(7),updated_at:ago(7)},
        {id:104,member_id:third,member_username:'alex.chen',product_id:1,rating:5,review_text:'Exactly what I was looking for. It fits neatly on my desk and has become part of my daily routine.',created_at:ago(22),updated_at:ago(20)},
      ],
      comments:[
        {id:201,review_id:101,member_id:other,member_username:'jane.taylor',parent_comment_id:null,comment_text:'Does it fit in a standard backpack side pocket?',created_at:ago(2),deleted_at:null},
        {id:202,review_id:101,member_id:me.id,member_username:me.name,parent_comment_id:201,comment_text:'Yes! It fits comfortably in the side pocket of mine.',created_at:ago(1.8),deleted_at:null},
        {id:203,review_id:101,member_id:other,member_username:'jane.taylor',parent_comment_id:202,comment_text:'That is really helpful, thank you.',created_at:ago(1.7),deleted_at:null},
        {id:204,review_id:103,member_id:me.id,member_username:me.name,parent_comment_id:null,comment_text:'Agreed, a forest green version would be lovely.',created_at:ago(4),deleted_at:null},
      ]
    };
  }
  function read() {
    try {const data=JSON.parse(localStorage.getItem(key())); if (Array.isArray(data?.reviews) && Array.isArray(data?.comments)) return data;} catch {}
    const data=initial(); localStorage.setItem(key(),JSON.stringify(data)); return data;
  }
  const write=data => localStorage.setItem(key(),JSON.stringify(data));
  const reset=() => localStorage.removeItem(key());
  const mine=() => read().reviews.filter(r => r.member_id===Site.user().id);
  function saveReview({id,product_id,rating,review_text}) {
    const data=read(), me=Site.user();
    if (!Number.isInteger(Number(rating)) || rating<1 || rating>5) throw new Error('Choose a rating from 1 to 5.');
    const text=String(review_text).trim(); if (!text || text.length>2000) throw new Error('Write a review between 1 and 2,000 characters.');
    if (id) {const r=data.reviews.find(r => r.id===Number(id)); if (!r || r.member_id!==me.id) throw new Error('This review is unavailable.'); r.rating=Number(rating); r.review_text=text; r.updated_at=new Date().toISOString();}
    else {if (data.reviews.some(r => r.member_id===me.id && r.product_id===Number(product_id))) throw new Error('You already reviewed this product. Update it from My reviews.'); data.reviews.push({id:Math.max(Date.now(),...data.reviews.map(r => r.id+1)),member_id:me.id,member_username:me.name,product_id:Number(product_id),rating:Number(rating),review_text:text,created_at:new Date().toISOString(),updated_at:new Date().toISOString()});}
    write(data);
  }
  function deleteReview(id) {const data=read(), r=data.reviews.find(r => r.id===Number(id)); if (!r || r.member_id!==Site.user().id) throw new Error('This review is unavailable.'); data.reviews=data.reviews.filter(r => r.id!==Number(id)); data.comments=data.comments.filter(c => c.review_id!==Number(id)); write(data);}
  function comment(reviewId,text,parentId=null) {
    const data=read(), me=Site.user(), review=data.reviews.find(r => r.id===reviewId);
    if (!review) throw new Error('This review is unavailable.');
    text=String(text).trim(); if (!text || text.length>1000) throw new Error('Write a comment between 1 and 1,000 characters.');
    if (parentId===null && review.member_id===me.id) throw new Error('Reply to another member’s comment on your review.');
    if (parentId!==null) {const parent=data.comments.find(c => c.id===parentId && c.review_id===reviewId); if (!parent || parent.deleted_at) throw new Error('This comment is no longer available for replies.'); if (review.member_id===me.id && parent.member_id===me.id) throw new Error('On your review, reply to a comment written by another member.');}
    data.comments.push({id:Math.max(Date.now(),...data.comments.map(c => c.id+1)),review_id:reviewId,member_id:me.id,member_username:me.name,parent_comment_id:parentId,comment_text:text,created_at:new Date().toISOString(),deleted_at:null}); write(data);
  }
  function deleteComment(id) {const data=read(), c=data.comments.find(c => c.id===id); if (!c || c.member_id!==Site.user().id) throw new Error('You can delete only your own comments.'); c.comment_text=null; c.deleted_at=new Date().toISOString(); write(data);}
  function sales(filters) {
    const people=[['johnsmith','M',26],['janetaylor','F',32],['alexchen','M',41],['sarahlim','F',23],['daniellee','M',35],['ameliatan','F',29]];
    const items=[['Classic Bottle',18.9],['Insulated Bottle',34.9],['Sports Bottle',38.9],['Tumbler',29.9]];
    const lines=Array.from({length:30},(_,i) => {const person=people[Math.floor(i/2)%people.length], item=items[i%items.length], d=new Date(); d.setDate(d.getDate()-(i*2+1)); d.setHours(14,0,0,0); return {member_id:Math.floor(i/2)%people.length+1,customer_name:person[0],gender:person[1],age:person[2],product_type:item[0],unit_price:item[1],quantity:(i%3)+1,order_id:Math.floor(i/2)+1,order_datetime:d.toISOString(),status:i%7===0?'CANCELLED':i%5===0?'PACKING':'COMPLETED'};});
    // Both lines belonging to an order share the customer, date, and status.
    lines.forEach((l,i) => {if (i%2) {const p=lines[i-1]; ['member_id','customer_name','gender','age','order_datetime','status'].forEach(k => l[k]=p[k]);}});
    const filtered=lines.filter(l => (!filters.startDate || l.order_datetime.slice(0,10)>=filters.startDate) && (!filters.endDate || l.order_datetime.slice(0,10)<=filters.endDate) && (!filters.category || l.product_type===filters.category) && (!filters.gender || l.gender===filters.gender) && (!filters.status || l.status===filters.status) && (filters.minAge==='' || l.age>=Number(filters.minAge)) && (filters.maxAge==='' || l.age<=Number(filters.maxAge)));
    const groups=new Map();
    filtered.forEach(l => {let g=groups.get(l.member_id); if (!g) {g={member_id:l.member_id,customer_name:l.customer_name,gender:l.gender,age:l.age,orders:new Set(),types:new Set(),statuses:new Set(),total_quantity:0,total_spending:0,latest_order_date:l.order_datetime}; groups.set(l.member_id,g);} g.orders.add(l.order_id); g.types.add(l.product_type); g.statuses.add(l.status); g.total_quantity+=l.quantity; g.total_spending+=l.quantity*l.unit_price; if(l.order_datetime>g.latest_order_date)g.latest_order_date=l.order_datetime;});
    const rows=[...groups.values()].map(g => ({member_id:g.member_id,customer_name:g.customer_name,gender:g.gender,age:g.age,product_types:[...g.types].join(', '),order_statuses:[...g.statuses].sort().join(', '),total_orders:g.orders.size,total_quantity:g.total_quantity,total_spending:g.total_spending,average_order_value:g.total_spending/g.orders.size,latest_order_date:g.latest_order_date}));
    const field={order_date:'latest_order_date',total_amount:'total_spending',status:'order_statuses'}[filters.sortBy] || filters.sortBy;
    rows.sort((a,b) => (typeof a[field]==='string' ? a[field].localeCompare(b[field]) : a[field]-b[field])*(filters.direction==='ASC'?1:-1) || a.member_id-b.member_id);
    const orders=new Set(filtered.map(l => l.order_id)).size, amount=filtered.reduce((n,l) => n+l.quantity*l.unit_price,0);
    return {rows,summary:{total_orders:orders,total_revenue:amount,total_customers:groups.size,average_order_value:orders?amount/orders:0}};
  }
  return {read,reset,mine,saveReview,deleteReview,comment,deleteComment,sales};
})();
