-- Enable only if pg_cron is already installed.
select cron.schedule('jnx06-utc-settlement','2 0 * * *','select jnx06.settle_due()');
