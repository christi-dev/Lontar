-- Jalankan di SQL Editor Supabase saat penulisan lama telah dihentikan.
-- Salin nilai JSON satu sel hasil. Jangan simpan hasil di Git.
select json_build_object(
 'products', coalesce((select json_agg(p order by id) from public.products p),'[]'),
 'orders', coalesce((select json_agg(o order by created_at,id) from public.orders o),'[]'),
 'order_items', coalesce((select json_agg(i order by id) from public.order_items i),'[]'),
 'notifications', coalesce((select json_agg(n order by created_at,id) from public.notifications n),'[]')
) as snapshot;
