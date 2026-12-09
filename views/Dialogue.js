var Dialogue=Function.extend(ViewBase, function () {
	var _=this(Dialogue);
	Dialogue=_[Dialogue];

	function Dialogue() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_lastMessages=null;
		$this.m_lastNode=null;
		$this.m_lastConsulting=null;
		$this.m_lastLocale=null;
		$this.m_urls=new Map();
	}

	Dialogue.Name='Dialogue';
	Dialogue.TitleKey='dialogue';
	Dialogue.MinimumWidth=340;
	Dialogue.Weight=0.42;

	'@@override'
	_['public'].GetLayout=function () {
		return String.raw`
<style>
.ca-app .ca-right{width:100%;height:100%;min-width:0;display:flex;flex-direction:column;min-height:0}
.ca-app .ca-messages{flex:1;min-height:0;overflow:auto;padding:14px}
.ca-app .ca-list{display:flex;flex-direction:column;gap:13px}
.ca-app .ca-message{max-width:88%;align-self:flex-start;border:1px solid #263653;background:#121d33;padding:11px 13px;border-radius:13px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
.ca-app .ca-message.ca-source,.ca-app .ca-thinking.ca-source{align-self:flex-end;background:#4a36f5;border-color:#4a36f5}
.ca-app .ca-message small{display:block;color:#a7b6cf;font-size:10px;margin-bottom:5px}
.ca-app .ca-message img,.ca-app .ca-message video{max-width:100%;max-height:230px;display:block;margin:5px 0 8px;border-radius:5px}
.ca-app .ca-message .ca-prompt{font-size:11px;border-top:1px solid #344563;margin-top:9px;padding-top:8px;color:#c5d1ef}
.ca-app .ca-composer{flex:none;border-top:1px solid #263248;background:#101828;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.ca-app textarea{width:100%;min-height:64px;max-height:160px;resize:vertical;border:1px solid #354563;border-radius:9px;background:#090e19;color:#f3f5ff;padding:10px}
.ca-app .ca-input-row{display:flex;gap:7px;align-items:flex-end}
.ca-app .ca-input-row textarea{flex:1}
.ca-app .ca-thinking{align-self:flex-start;max-width:88%;padding:10px 12px;background:#202447;border:1px solid #5140ef;border-radius:9px;color:#e5e7eb;font-size:12px}
.ca-app .ca-thinking:before{content:"";display:inline-block;width:10px;height:10px;margin-right:8px;border:2px solid #a899ff;border-top-color:transparent;border-radius:50%;vertical-align:middle;animation:ca-spin .8s linear infinite}
@keyframes ca-spin{to{transform:rotate(360deg)}}
.ca-app .ca-messages,.ca-app .ca-message-text{user-select:text;-webkit-user-select:text}
.ca-app .ca-message-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:5px}
.ca-app .ca-message-header small{margin-bottom:0}
.ca-app .ca-message-copy{flex:none;padding:1px 5px;font-size:10px;line-height:1.4;background:transparent;border:0;color:#b9c8e6}
.ca-app .ca-source .ca-message-copy{color:#fff}
</style>
<section class="ca-right"><div class="ca-messages" data-role="messages"><div class="ca-list" data-role="message-list"></div></div><div class="ca-composer"><div class="ca-input-row"><textarea data-role="input" data-i18n-placeholder="input" placeholder="Discuss an idea, draw a rectangle, inspect code, or create a local tool…"></textarea><button class="ca-primary" data-control="send">Send</button><button data-control="stop" hidden>Stop</button></div></div></section>
`;
	};

	_['public'].GetInput=function () {
		let input=this.Node('input');
		let value=input?.value;
		if (null!=input) {
			input.value='';
		}
		return value;
	};

	_['public'].GetUrl=function (media) {
		if (null==media?.Data) {
			return null;
		}
		let $this=_(this);
		if (false===$this.m_urls.has(media)) {
			$this.m_urls.set(media, URL.createObjectURL(media.Data));
		}
		return $this.m_urls.get(media);
	};

	'@@override'
	_['public'].Dispose=function () {
		let $this=_(this);
		for (let url of $this.m_urls.values()) {
			URL.revokeObjectURL(url);
		}
		$this.m_urls.clear();
	};

	_['public'].Submit=function (workspace) {
		return workspace.Conversation.Receive(this.props.Sender, this.GetInput(), null, this.props.Recipient);
	};

	'@@override'
	_['public'].HandleClick=function (event, workspace) {
		let target=event.target.closest?.('[data-control]');
		if ((null==target)||(true!==_(this).m_root?.contains(target))) {
			return;
		}
		if (target.dataset.control==='copy-message') {
			let message=workspace.Conversation.GetMessages().find((entry) => entry.Id===target.dataset.messageId);
			if (null!=message) {
				return this.CopyText(message.Text);
			}
			return;
		}
		if (target.dataset.control==='send') {
			return this.Submit(workspace);
		}
		if (target.dataset.control==='stop') {
			workspace.Conversation.Stop(this.props.Recipient);
		}
	};

	_['public'].CopyText=async function (value) {
		if (undefined!==navigator.clipboard?.writeText) {
			try {
				await navigator.clipboard.writeText(value);
				return;
			}
			catch (error) {
				console.warn('Clipboard API unavailable:', error);
			}
		}
		let input=document.createElement('textarea');
		input.value=value;
		input.style.position='fixed';
		input.style.opacity='0';
		document.body.appendChild(input);
		try {
			input.select();
			if (false===document.execCommand('copy')) {
				ThrowHelper.Throw('Unable to copy message.');
			}
		}
		finally {
			input.remove();
		}
	};

	'@@override'
	_['public'].HandleKeyDown=function (event, workspace) {
		if ((event.target!==this.Node('input'))||(event.key!=='Enter')||(true===event.shiftKey)||(true===event.isComposing)) {
			return;
		}
		event.preventDefault();
		return this.Submit(workspace);
	};

	'@@override'
	_['public'].Update=function (workspace, text, locale) {
		let $this=_(this);
		if (null==$this.m_root) {
			return;
		}
		new HtmlNode($this.m_root.querySelector('[data-control="send"]')).SetText(text('send'));
		let stop=$this.m_root.querySelector('[data-control="stop"]');
		if (null!=stop) {
			stop.hidden=!workspace.Conversation.IsConsulting(this.props.Recipient); stop.textContent=text('stop');
		}
		let messages=workspace.Conversation.GetMessages();
		let pending=workspace.Conversation.GetParticipants().filter((participant) => workspace.Conversation.IsConsulting(participant));
		let list=this.Node('message-list');
		if (null==list) {
			$this.m_lastNode=null; return;
		}
		if (false===((messages!==$this.m_lastMessages)||(pending.length!==($this.m_lastConsulting?.length??-1))
			||(false===pending.every((participant, index) => participant===$this.m_lastConsulting[index]))
			||(list!==$this.m_lastNode)||(locale!==$this.m_lastLocale))) {
			return;
		}
		let items=messages.map((message) => {
			let item=document.createElement('div');
			item.className=`ca-message${message.Sender===this.props.Sender?' ca-source':''}`;
			let header=document.createElement('div');
			header.className='ca-message-header';
			let time=document.createElement('small');
			time.textContent=`${message.Sender.Name} · ${message.Timestamp?.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})??''}`;
			header.appendChild(time);
			let copy=document.createElement('button');
			copy.type='button';
			copy.className='ca-message-copy';
			copy.dataset.control='copy-message';
			copy.dataset.messageId=message.Id;
			copy.textContent=text('copy');
			header.appendChild(copy);
			item.appendChild(header);
			let source=((message.Attachment instanceof Media.Image)||(message.Attachment instanceof Media.Video))?this.GetUrl(message.Attachment):null;
			if (source!==null) {
				let preview=document.createElement(message.Attachment instanceof Media.Video?'video':'img');
				if (message.Attachment instanceof Media.Video) {
					preview.controls=true;
					preview.playsInline=true;
					preview.preload='metadata';
				}
				preview.src=source;
				if (message.Attachment instanceof Media.Image) {
					preview.alt='Media result';
				}
				preview.addEventListener(message.Attachment instanceof Media.Video?'loadedmetadata':'load', () => {
					let area=list.closest('.ca-messages');
					if (null!=area) {
						area.scrollTop=area.scrollHeight;
					}
				});
				item.appendChild(preview);
			}
			let body=document.createElement('div');
			body.className='ca-message-text';
			body.textContent=message.Text;
			item.appendChild(body);
			return item;
		});
		for (let participant of pending) {
			let thinking=document.createElement('div');
			thinking.className=`ca-thinking${participant===this.props.Sender?' ca-source':''}`;
			thinking.setAttribute('role', 'status');
			thinking.setAttribute('aria-live', 'polite');
			thinking.textContent=`${participant.Name} · ${text('thinking')}`;
			items.push(thinking);
		}
		list.replaceChildren(...items);
		let used=new Set(messages.map((message) => message.Attachment));
		for (let [media, url] of $this.m_urls) {
			if (false===used.has(media)) {
				URL.revokeObjectURL(url);
				$this.m_urls.delete(media);
			}
		}
		$this.m_lastMessages=messages;
		$this.m_lastNode=list;
		$this.m_lastConsulting=pending;
		$this.m_lastLocale=locale;
		let area=list.closest('.ca-messages');
		if (null!=area) {
			area.scrollTop=area.scrollHeight;
		}
	};

	_['protected'].m_lastMessages=null;
	_['protected'].m_lastNode=null;
	_['protected'].m_lastConsulting=null;
	_['protected'].m_lastLocale=null;
	_['protected'].m_urls=null;
});
