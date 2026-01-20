-- Add check_in_time and check_out_time columns to reconciliation_requests
ALTER TABLE public.reconciliation_requests
ADD COLUMN check_in_time TIME,
ADD COLUMN check_out_time TIME;

-- Add comment explaining these columns
COMMENT ON COLUMN public.reconciliation_requests.check_in_time IS 'Time for missed check-in (used when request_type is missed_check_in or missed_both)';
COMMENT ON COLUMN public.reconciliation_requests.check_out_time IS 'Time for missed check-out (used when request_type is missed_check_out or missed_both)';