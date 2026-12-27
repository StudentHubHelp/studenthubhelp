-- Pin the search path of private SECURITY DEFINER claim implementations.
alter function private.submit_owner_claim_request_impl(text,text,text,text,text,text,text,text,text)
  set search_path = '';

alter function private.admin_review_claim_request_impl(bigint,text,text)
  set search_path = '';
