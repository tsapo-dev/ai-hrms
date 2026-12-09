export type Employee = {
  id: number
  name: string
  title: string
  department: string
  cluster: string
  sbu: string
  status: 'Active' | 'On Leave' | 'On Notice'
  email: string
  phone: string
  avatar: string
  joined: string
  completeness: number
}

export const employees: Employee[] = [
  { id: 1, name: 'Amara Okafor', title: 'Head of Human Resources', department: 'Human Resources', cluster: 'Lagos HQ', sbu: 'Corporate Services', status: 'Active', email: 'amara.okafor@company.com', phone: '+234 801 204 1182', avatar: 'AO', joined: '14 Mar 2018', completeness: 96 },
  { id: 2, name: 'Daniel Mensah', title: 'Senior Finance Manager', department: 'Finance', cluster: 'Accra', sbu: 'West Africa', status: 'Active', email: 'daniel.mensah@company.com', phone: '+233 24 310 2044', avatar: 'DM', joined: '02 Jun 2020', completeness: 88 },
  { id: 3, name: 'Zainab Bello', title: 'Regional Sales Lead', department: 'Commercial', cluster: 'Abuja', sbu: 'West Africa', status: 'On Leave', email: 'zainab.bello@company.com', phone: '+234 803 441 7780', avatar: 'ZB', joined: '19 Sep 2019', completeness: 92 },
  { id: 4, name: 'Michael Adeyemi', title: 'IT Infrastructure Analyst', department: 'Information Technology', cluster: 'Lagos HQ', sbu: 'Technology', status: 'Active', email: 'michael.adeyemi@company.com', phone: '+234 706 212 0091', avatar: 'MA', joined: '11 Jan 2022', completeness: 81 },
  { id: 5, name: 'Grace Ncube', title: 'Operations Supervisor', department: 'Operations', cluster: 'Harare', sbu: 'Southern Africa', status: 'On Notice', email: 'grace.ncube@company.com', phone: '+263 77 118 4412', avatar: 'GN', joined: '28 Aug 2021', completeness: 74 },
  { id: 6, name: 'Samuel Boateng', title: 'Procurement Officer', department: 'Supply Chain', cluster: 'Kumasi', sbu: 'West Africa', status: 'Active', email: 'samuel.boateng@company.com', phone: '+233 55 422 1930', avatar: 'SB', joined: '07 Feb 2023', completeness: 69 },
]

export const workforceTrend = [
  { month: 'Jan', employees: 1120, hires: 24, exits: 12 },
  { month: 'Feb', employees: 1142, hires: 31, exits: 9 },
  { month: 'Mar', employees: 1168, hires: 38, exits: 12 },
  { month: 'Apr', employees: 1190, hires: 29, exits: 7 },
  { month: 'May', employees: 1214, hires: 36, exits: 12 },
  { month: 'Jun', employees: 1242, hires: 41, exits: 13 },
]

export const clusterData = [
  { name: 'Lagos HQ', value: 410 },
  { name: 'Abuja', value: 248 },
  { name: 'Accra', value: 226 },
  { name: 'Kumasi', value: 182 },
  { name: 'Harare', value: 176 },
]

export const sbuData = [
  { name: 'West Africa', value: 658 },
  { name: 'Corporate', value: 244 },
  { name: 'Technology', value: 198 },
  { name: 'Southern Africa', value: 142 },
]
