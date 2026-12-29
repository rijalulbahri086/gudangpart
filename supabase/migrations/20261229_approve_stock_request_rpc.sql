-- Atomic RPC function for approving a stock request in a single database transaction.
-- Run this SQL in the Supabase SQL Editor to enable atomic approvals without race conditions.

CREATE OR REPLACE FUNCTION public.approve_stock_request(
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_caller_role text;
  v_req record;
  v_current_stock integer := 0;
  v_new_stock integer := 0;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: sesi login tidak ditemukan';
  END IF;

  SELECT role INTO v_caller_role
  FROM public.users
  WHERE id = v_caller_id;

  IF v_caller_role IS DISTINCT FROM 'ADMIN' THEN
    RAISE EXCEPTION 'Forbidden: hanya Admin yang dapat menyetujui request';
  END IF;

  -- Lock the stock_request row so it cannot be approved twice concurrently
  SELECT *
  INTO v_req
  FROM public.stock_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request tidak ditemukan';
  END IF;

  IF v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Request sudah diproses sebelumnya (status: %)', v_req.status;
  END IF;

  -- Only lock and update spare_parts when the request references an actual spare part
  IF v_req.spare_part_id IS NOT NULL THEN
    SELECT stock
    INTO v_current_stock
    FROM public.spare_parts
    WHERE id = v_req.spare_part_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Spare part tidak ditemukan di master data';
    END IF;

    IF v_req.type = 'MASUK' THEN
      v_new_stock := v_current_stock + v_req.quantity;
    ELSE
      v_new_stock := v_current_stock - v_req.quantity;
      IF v_new_stock < 0 THEN
        RAISE EXCEPTION 'Stok tidak mencukupi (sisa stok saat ini: %)', v_current_stock;
      END IF;
    END IF;

    UPDATE public.spare_parts
    SET stock = v_new_stock
    WHERE id = v_req.spare_part_id;
  END IF;

  UPDATE public.stock_requests
  SET status = 'APPROVED',
      approved_by = v_caller_id
  WHERE id = v_req.id;

  INSERT INTO public.stock_logs (
    request_id,
    spare_part_id,
    actor_id,
    type,
    quantity,
    stock_before,
    stock_after,
    machine_line,
    machine_name
  ) VALUES (
    v_req.id,
    v_req.spare_part_id,
    v_req.requester_id,
    v_req.type,
    v_req.quantity,
    v_current_stock,
    v_new_stock,
    v_req.machine_line,
    v_req.machine_name
  );

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'stock_before', v_current_stock,
    'stock_after', v_new_stock
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_stock_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_stock_request(uuid) TO authenticated;
