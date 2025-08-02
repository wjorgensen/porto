import { useState } from 'react'
import { Button } from '@porto/apps/components'
import type { Address } from 'ox'
import { Hooks } from 'porto/remote'
import { ZkEmailVerification } from './ZkEmailVerification'
import { porto } from '~/lib/Porto'
import { Layout } from '~/routes/-components/Layout'
import LucideLogIn from '~icons/lucide/log-in'
import LucideShieldCheck from '~icons/lucide/shield-check'

export function VerifyEmailEnhanced(props: VerifyEmailEnhanced.Props) {
  const { address, email, loading, onApprove, onReject, useZkEmail = true } = props
  const [showZkEmail, setShowZkEmail] = useState(false)

  const account = Hooks.useAccount(porto, { address })

  if (showZkEmail && useZkEmail && address) {
    return (
      <Layout>
        <Layout.Header>
          <Layout.Header.Default
            icon={LucideShieldCheck}
            title="zkEmail Verification"
            variant="default"
          />
        </Layout.Header>

        <Layout.Content>
          <ZkEmailVerification
            email={email}
            account={address}
            onVerified={(emailHash, proof) => {
              // Pass the proof data to the approval handler
              onApprove({ emailHash, proof })
            }}
            onCancel={() => setShowZkEmail(false)}
          />
        </Layout.Content>
      </Layout>
    )
  }

  return (
    <Layout loading={loading} loadingTitle="Verifying...">
      <Layout.Header>
        <Layout.Header.Default
          icon={LucideLogIn}
          title="Verify Email"
          variant="default"
        />
      </Layout.Header>

      <Layout.Content>
        <div className="rounded-lg bg-th_field">
          <div className="px-3 pt-2 font-medium text-[14px] text-th_field-secondary">
            Email
          </div>
          <div className="max-h-[160px] overflow-auto px-3 pb-2">
            <pre className="whitespace-pre-wrap font-sans text-[14px] text-th_base">
              {email}
            </pre>
          </div>
        </div>

        {useZkEmail && (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
            <div className="flex items-center gap-2 text-sm">
              <LucideShieldCheck className="h-4 w-4 text-blue-600" />
              <p className="text-blue-900">
                This will use zkEmail for enhanced security and device management
              </p>
            </div>
          </div>
        )}
      </Layout.Content>

      <Layout.Footer>
        <Layout.Footer.Actions>
          <Button
            className="flex-grow"
            onClick={() => onReject()}
            type="button"
          >
            No thanks
          </Button>

          <Button
            className="flex-grow"
            onClick={() => {
              if (useZkEmail) {
                setShowZkEmail(true)
              } else {
                onApprove()
              }
            }}
            type="button"
            variant="primary"
          >
            Verify email
          </Button>
        </Layout.Footer.Actions>

        {account?.address && (
          <Layout.Footer.Account address={account.address} />
        )}
      </Layout.Footer>
    </Layout>
  )
}

export namespace VerifyEmailEnhanced {
  export type Props = {
    address?: Address.Address | undefined
    email: string
    loading?: boolean | undefined
    onApprove: (data?: any) => void
    onReject: () => void
    useZkEmail?: boolean
  }
}