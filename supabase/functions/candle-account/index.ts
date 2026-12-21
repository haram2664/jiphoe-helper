// Supabase Auth owns the password and its verification. Return only the stable user id.
Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, {status:405})
  const {mode, login, password} = await request.json().catch(()=>null) ?? {}
  if (!['register','login'].includes(mode) || typeof login !== 'string' ||
      !/^[a-z0-9_]{4,24}$/.test(login) || typeof password !== 'string' ||
      password.length < 10 || password.length > 100) return new Response(null,{status:400})
  const credentials = {email: `${login}@accounts.jiphoe-helper.baze.cloud`, password}
  const register = mode === 'register'
  const key = Deno.env.get(register?'SUPABASE_SERVICE_ROLE_KEY':'SUPABASE_ANON_KEY')!
  const endpoint = register ? 'admin/users' : 'token?grant_type=password'
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/${endpoint}`, {
    method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
    body:JSON.stringify(register?{...credentials,email_confirm:true}:credentials),
  })
  if (!response.ok) return new Response(null,{status:response.status})
  const result = await response.json()
  const user = register ? result : result.user
  if (!user?.id || user.email !== credentials.email || !user.email_confirmed_at)
    return new Response(null,{status:403})
  return Response.json({id:user.id},{headers:{'Cache-Control':'no-store'}})
})
