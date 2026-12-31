-- When a product was first sprayed. From then on its label belongs to a spray record, so only an owner can delete the product or its label.
alter table product add column finished_at text;
update product set finished_at = (select min(r.created_at) from record r join job j on j.id = r.job_id, json_each(j.products) used where r.workspace_id = product.workspace_id and used.value = product.id);
create trigger product_sprayed after insert on record
begin update product set finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where workspace_id = new.workspace_id and finished_at is null and id in (select used.value from job j, json_each(j.products) used where j.id = new.job_id); end;
