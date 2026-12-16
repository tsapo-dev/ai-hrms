import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createApiClient, ApiRequestError } from '../src/services/api.ts'
import {
  createEmployeeService,
  isValidEmployeeRegistrationPosition,
} from '../src/services/employees.ts'
import { createAssignmentService } from '../src/services/assignments.ts'
import { createDocumentService } from '../src/services/documents.ts'
import { createContractService } from '../src/services/contracts.ts'

const employeeId = '22222222-2222-4222-8222-222222222222'
const sbuId = '11111111-1111-4111-8111-111111111111'
const departmentId = '33333333-3333-4333-8333-333333333333'
const positionId = '44444444-4444-4444-8444-444444444444'

const employee = {
  id: employeeId,
  employee_number: 'GROUP-0001',
  first_name: 'Ada',
  surname: 'Example',
  other_names: null,
  date_of_birth: null,
  gender: null,
  email: null,
  phone: null,
  residential_address: null,
  emergency_contact_name: null,
  emergency_contact_phone: null,
  emergency_contact_relationship: null,
  profile_photo_path: null,
  hire_date: '2022-03-01',
  employment_status: 'active',
  is_active: true,
  current_employment: null,
}

const registration = {
  employee_number: 'GROUP-0002',
  first_name: 'Grace',
  surname: 'Hopper',
  hire_date: '2026-02-01',
  position_id: positionId,
  national_id: 'ID-0002',
  reporting_manager_id: employeeId,
}

test('employee registration posts the backend-supported payload and parses the created profile ID', async () => {
  let request
  const service = createEmployeeService(async (path, init) => {
    request = { path, init }
    return { id: employeeId }
  })

  assert.deepEqual(await service.createEmployee(registration), { id: employeeId })
  assert.equal(request.path, 'employees')
  assert.equal(request.init.method, 'POST')
  assert.equal(request.init.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(request.init.body), registration)
})

test('employee profile patch uses only the existing patch endpoint and parses the response', async () => {
  let request
  const service = createEmployeeService(async (path, init) => {
    request = { path, init }
    return employee
  })
  const payload = { first_name: 'Augusta', email: 'augusta@example.test' }

  assert.equal((await service.updateEmployee(employeeId, payload)).first_name, 'Ada')
  assert.equal(request.path, `employees/${employeeId}`)
  assert.equal(request.init.method, 'PATCH')
  assert.deepEqual(JSON.parse(request.init.body), payload)
})

test('registration position validation requires an active linked department and matching active position', () => {
  const activeLink = [{
    sbu_id: sbuId,
    department_id: departmentId,
    is_active: true,
    department: { id: departmentId, is_active: true },
  }]
  const activePosition = [{
    id: positionId,
    sbu_id: sbuId,
    department_id: departmentId,
    is_active: true,
  }]

  assert.equal(isValidEmployeeRegistrationPosition(sbuId, departmentId, positionId, activeLink, activePosition), true)
  assert.equal(isValidEmployeeRegistrationPosition(sbuId, '55555555-5555-4555-8555-555555555555', positionId, activeLink, activePosition), false)
  assert.equal(isValidEmployeeRegistrationPosition(sbuId, departmentId, positionId, [{ ...activeLink[0], is_active: false }], activePosition), false)
  assert.equal(isValidEmployeeRegistrationPosition(sbuId, departmentId, positionId, activeLink, [{ ...activePosition[0], sbu_id: '55555555-5555-4555-8555-555555555555' }]), false)
})

test('employee service preserves validation, duplicate, and permission API errors', async () => {
  for (const status of [409, 422, 403]) {
    const service = createEmployeeService(async () => { throw new ApiRequestError(status, 'request rejected') })
    await assert.rejects(service.createEmployee(registration), (error) => error.status === status)
  }
})

test('employee registration uses the authenticated API client bearer header', async () => {
  let authorization
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    getAccessToken: async () => 'test-access-token',
    clearSession: async () => {},
    fetcher: async (_url, init) => {
      authorization = new Headers(init.headers).get('Authorization')
      return new Response(JSON.stringify({ id: employeeId }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })
  const service = createEmployeeService(client)

  await service.createEmployee(registration)
  assert.equal(authorization, 'Bearer test-access-token')
})

test('assignment history uses the authenticated assignment endpoint and preserves filters', async () => {
  let request
  const service = createAssignmentService(async (path, init) => {
    request = { path, init }
    return { items: [], total: 0, limit: 20, offset: 0 }
  })

  assert.deepEqual(await service.listAssignments({
    limit: 20,
    offset: 0,
    profile_id: employeeId,
    assignment_status: 'active',
  }), { items: [], total: 0, limit: 20, offset: 0 })
  assert.equal(request.path, `assignments?limit=20&offset=0&profile_id=${employeeId}&assignment_status=active`)
})

test('employee document service uses metadata and short-lived signed URL endpoints', async () => {
  const paths = []
  const document = {
    id: '55555555-5555-4555-8555-555555555555',
    profile_id: employeeId,
    document_type: 'Employment contract',
    document_title: null,
    file_name: 'contract.pdf',
    mime_type: 'application/pdf',
    file_size: 128,
    issue_date: null,
    expiry_date: null,
    verification_status: 'pending',
    uploaded_at: '2026-01-01T12:00:00Z',
    employee: null,
  }
  const service = createDocumentService(async (path) => {
    paths.push(path)
    if (path.startsWith('documents?')) {
      return { items: [document], total: 1, limit: 20, offset: 0 }
    }
    return {
      url: 'https://storage.example.test/signed',
      expires_in: 60,
      file_name: 'contract.pdf',
      mime_type: 'application/pdf',
    }
  })

  assert.equal((await service.listDocuments({ limit: 20, search: 'contract' })).items[0].id, document.id)
  assert.equal((await service.getDocumentSignedUrl(document.id, true)).expires_in, 60)
  assert.deepEqual(paths, [
    'documents?limit=20&search=contract',
    `documents/${document.id}/signed-url?download=true`,
  ])
})

test('employee document requests send the authenticated bearer token', async () => {
  let authorization
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    getAccessToken: async () => 'test-access-token',
    clearSession: async () => {},
    fetcher: async (_url, init) => {
      authorization = new Headers(init.headers).get('Authorization')
      return new Response(JSON.stringify({
        items: [],
        total: 0,
        limit: 20,
        offset: 0,
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })

  await createDocumentService(client).listDocuments({ limit: 20 })
  assert.equal(authorization, 'Bearer test-access-token')
})

test('contract service lists and creates using the backend contract schema', async () => {
  let listPath
  let createRequest
  const contract = {
    id: '55555555-5555-4555-8555-555555555555',
    profile_id: employeeId,
    contract_number: 'CTR-001',
    contract_type: 'fixed_term',
    start_date: '2026-01-01',
    expiry_date: '2027-01-01',
    probation_start_date: null,
    probation_end_date: null,
    renewal_status: 'not_due',
    notice_period_days: 30,
    contract_status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    employee: {
      id: employeeId,
      employee_number: 'GROUP-0001',
      first_name: 'Ada',
      other_names: null,
      surname: 'Example',
    },
  }
  const service = createContractService(async (path, init) => {
    if (init) {
      createRequest = { path, init }
      return contract
    }
    listPath = path
    return { items: [contract], total: 1, limit: 20, offset: 0 }
  })
  const payload = {
    profile_id: employeeId,
    contract_number: 'CTR-001',
    contract_type: 'fixed_term',
    start_date: '2026-01-01',
    expiry_date: '2027-01-01',
  }

  assert.equal((await service.listContracts({
    limit: 20,
    search: 'CTR-001',
    contract_status: 'active',
  })).items[0].contract_number, 'CTR-001')
  assert.equal(listPath, 'contracts?limit=20&search=CTR-001&contract_status=active')
  assert.equal((await service.createContract(payload)).id, contract.id)
  assert.equal(createRequest.path, 'contracts')
  assert.equal(createRequest.init.method, 'POST')
  assert.equal(createRequest.init.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(createRequest.init.body), payload)
})

test('contract creation uses the authenticated API client bearer token', async () => {
  let authorization
  const contract = {
    id: '55555555-5555-4555-8555-555555555555',
    profile_id: employeeId,
    contract_number: 'CTR-001',
    contract_type: 'fixed_term',
    start_date: '2026-01-01',
    expiry_date: '2027-01-01',
    probation_start_date: null,
    probation_end_date: null,
    renewal_status: 'not_due',
    notice_period_days: 30,
    contract_status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    employee: null,
  }
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    getAccessToken: async () => 'test-access-token',
    clearSession: async () => {},
    fetcher: async (_url, init) => {
      authorization = new Headers(init.headers).get('Authorization')
      return new Response(JSON.stringify(contract), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })
  await createContractService(client).createContract({
    profile_id: employeeId,
    contract_number: 'CTR-001',
    contract_type: 'fixed_term',
    start_date: '2026-01-01',
  })
  assert.equal(authorization, 'Bearer test-access-token')
})

test('employee screens refresh directory data and prevent self-edit in the profile UI', async () => {
  const [directory, profile, registrationForm, layout] = await Promise.all([
    readFile(new URL('../src/pages/EmployeeDirectory.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/EmployeeProfile.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/EmployeeRegistrationForm.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/Layout.tsx', import.meta.url), 'utf8'),
  ])
  assert.match(registrationForm, /listSbuDepartments\(sbuId/)
  assert.match(registrationForm, /active_only: true/)
  assert.match(registrationForm, /setDepartmentId\(''\)[\s\S]*setPositionId\(''\)/)
  assert.match(registrationForm, /isValidEmployeeRegistrationPosition/)
  assert.match(registrationForm, /national ID or passport number/i)
  assert.match(registrationForm, /invalidateQueries\(\{ queryKey: \['employees'\] \}\)/)
  assert.match(directory, /EmployeeRegistrationForm/)
  assert.match(layout, /\{ label: 'Employee Profiles', path: '\/employees'/)
  assert.doesNotMatch(layout, /path: '\/employees\/1'/)
  assert.match(profile, /!isOwnProfile/)
  assert.match(profile, /Own profile — read only/)
})

test('assignment and document screens use authenticated APIs with real loading and empty states', async () => {
  const [assignments, documents, modules] = await Promise.all([
    readFile(new URL('../src/pages/AssignmentsReadScreen.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/EmployeeDocumentsScreen.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/Modules.tsx', import.meta.url), 'utf8'),
  ])
  assert.match(assignments, /listAssignments\(/)
  assert.match(assignments, /query\.isPending/)
  assert.match(assignments, /query\.isError/)
  assert.match(assignments, /EmptyState/)
  assert.match(assignments, /PageControls/)
  assert.match(assignments, /employees\/\$\{employee\.profile_id\}/)
  assert.match(documents, /listDocuments\(/)
  assert.match(documents, /mutationFn: uploadDocument/)
  assert.match(documents, /getDocumentSignedUrl\(/)
  assert.match(documents, /documentsQuery\.isPending/)
  assert.match(documents, /documentsQuery\.isError/)
  assert.match(documents, /EmptyState/)
  assert.match(documents, /employee-documents private bucket/)
  assert.match(documents, /Supabase Storage denied access/)
  assert.match(modules, /Assignments: AssignmentsReadScreen/)
  assert.match(modules, /EmployeeDocumentsScreen/)
  assert.doesNotMatch(modules, /Amara Okafor.*Employment Contract|Daniel Mensah.*Professional Certificate/)
})

test('contracts screen loads API data and only offers creation to backend-authorised roles', async () => {
  const [contracts, modules] = await Promise.all([
    readFile(new URL('../src/pages/ContractsScreen.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/Modules.tsx', import.meta.url), 'utf8'),
  ])
  assert.match(contracts, /listContracts\(/)
  assert.match(contracts, /mutationFn: createContract/)
  assert.match(contracts, /contractsQuery\.isPending/)
  assert.match(contracts, /contractsQuery\.isError/)
  assert.match(contracts, /EmptyState/)
  assert.match(contracts, /super_administrator.*hr_manager.*hr_officer/)
  assert.match(contracts, /invalidateQueries\(\{ queryKey: \['contracts'\] \}\)/)
  assert.match(modules, /Contracts: ContractsScreen/)
  assert.doesNotMatch(contracts, /Amara Okafor|Daniel Mensah|Grace Ncube/)
})
