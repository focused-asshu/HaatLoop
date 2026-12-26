create extension if not exists pg_cron;
select cron.schedule('haatloop-reservation-expiry','* * * * *','select public.expire_orders()');
