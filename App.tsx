// @ts-nocheck
import './Function.extend.js';
import React from 'react';
import { Flow } from 'flow-sdk';
import { Resource } from './Resource.js';

var App=Function.extend(React.Component, function () {
	var _=this(App);
	App=_[App];

	function App(props) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_workspace=null;
		$this.m_typeLoader=null;
		$this.m_imageService=null;
		$this.m_videoService=null;
		$this.m_diagnostics=null;
		$this.m_error=null;
		$this.m_loading=false;
		$this.m_progress={File:'TypeLoader.js', Completed:0, Total:0};
		$this.m_reload=() => _(this).Load(this);
	}

	_['public'].componentDidMount=function () {
		try {
			Object.assign(globalThis, {React, Flow, Resource});
			_(this).Load(this);
		}
		catch (error) {
			let $this=_(this);
			$this.m_error=error;
			$this.m_loading=false;
			if (typeof ThrowHelper!=='undefined') {
				ThrowHelper.Report(error);
			}
			this.forceUpdate();
		}
	};

	_['public'].componentDidCatch=function (error) {
		let $this=_(this);
		$this.m_loading=false;
		($this.m_workspace)?.Dispose();
		$this.m_workspace=null;
		$this.m_error=error;
		if (typeof ThrowHelper!=='undefined') {
			ThrowHelper.Report(error);
		}
		try {
			this.forceUpdate();
		}
		catch (renderError) {
			if (typeof ThrowHelper!=='undefined') {
				ThrowHelper.Report(renderError, 'Unable to display the render failure:');
			}
		}
	};

	_['protected'].GetImageService=function () {
		let $this=_(this);
		if (null===$this.m_imageService) {
			$this.m_imageService=new ImageService(async (image) => {
				let source=new Image();
				source.src='data:'+image.mimeType+';base64,'+image.base64;
				await source.decode();
				if ((0===source.naturalWidth)||(0===source.naturalHeight)) {
					ThrowHelper.Throw('Unable to read image dimensions.');
				}
				return new Dimensions(source.naturalWidth, source.naturalHeight);
			});
		}
		return $this.m_imageService;
	};

	_['protected'].GetVideoService=function () {
		let $this=_(this);
		if (null===$this.m_videoService) {
			$this.m_videoService=new VideoService();
		}
		return $this.m_videoService;
	};

	_['protected'].CreateArtwork=function () {
		return new Artwork(() => _(this).GetImageService(), () => _(this).GetVideoService()
			, (event, image) => {
				let conversation=(_(this).m_workspace)?.GetDialogue()?.Conversation;
				conversation?.ReportResult(conversation.GetParticipant(), event, image);
			});
	};

	_['protected'].CreateConversation=function () {
		let conversation=new Conversation(_(this).m_typeLoader
			, () => _(this).GetImageService()
			, () => _(this).GetVideoService()
			, () => _(this).CreateArtwork()
			, (name, args, source) => (_(this).m_workspace)?.Invoke(name, args, source)??null);
		let assistant=new Assistant(
			(name, args, previous) => conversation.Invoke(name, args, previous)
			, (attachment) => _(this).GetImageService().GetRequestOptions(attachment)
			, (value) => _(this).GetImageService().GetAttachment(value));
		conversation.AddParticipant(assistant);
		conversation.Start(navigator.language).catch((error) => ThrowHelper.Report(error, 'Conversation error:'));
		return conversation;
	};

	_['protected'].Load=function (component) {
		let $this=_(component);
		if (true===$this.m_loading) {
			return;
		}
		try {
			$this.m_loading=true;
			$this.m_error=null;
			$this.m_progress={File:'TypeLoader.js', Completed:0, Total:0};
			component.forceUpdate();
			(Resource.Module).CreateAsync('TypeLoader', 'https://esm.sh/gh/kenkin360/FlowAssistant/TypeLoader.js?raw')
				.then((resource) => _(component).FinishLoad(component, resource))
				.catch((error) => _(component).FailLoad(component, error));
		}
		catch (error) {
			_(component).FailLoad(component, error);
		}
	};

	_['protected'].FinishLoad=async function (component, resource) {
		let $this=_(component);
		$this.m_typeLoader=(resource.GetValue()).Default;
		$this.m_progress={File:'TypeLoader.js', Completed:1, Total:0};
		component.forceUpdate();
		await ($this.m_typeLoader).Install({name:'Bundle', url:'https://esm.sh/gh/kenkin360/FlowAssistant/Bundle.js?raw'});
		let bundle=($this.m_typeLoader).GetDeclaration('Bundle');
		$this.m_progress={File:'Bundle.js', Completed:2, Total:(bundle.Config).length+2};
		component.forceUpdate();
		let loaded=await bundle.LoadAsync($this.m_typeLoader, (progress) => _(component).UpdateProgress(component, progress));
		await _(component).LoadTranslation(loaded);
		await _(component).LoadSources(loaded);
		await _(component).InitializeTypes();
		$this.m_loading=false;
		$this.m_workspace=new loaded.Workspace($this.m_typeLoader, $this.m_diagnostics
			, () => _(component).CreateArtwork(), () => _(component).CreateConversation());
		($this.m_workspace).Mount(document.body);
		component.forceUpdate();
	};

	_['protected'].UpdateProgress=function (component, progress) {
		_(component).m_progress=progress;
		if (progress.Key==='Modal') {
			_(component).MountDiagnostics(progress.Value);
		}
		component.forceUpdate();
	};

	_['protected'].MountDiagnostics=function (value) {
		if (null==value) {
			return;
		}
		let $this=_(this);
		if (null!==$this.m_diagnostics) {
			return;
		}
		$this.m_diagnostics=new Diagnostics();
		($this.m_diagnostics).Mount(document.body);
	};

	_['protected'].LoadTranslation=async function (loaded) {
		try {
			let locale=navigator.language??'en';
			await (loaded.DisplayText).GetInstance(/^en(?:-|$)/i.test(locale)?'en':locale);
		}
		catch (error) {
			ThrowHelper.Report(error, 'Translation failed:');
		}
	};

	_['protected'].LoadSources=async function (loaded) {
		try {
			let sources=await (loaded.SourceHelper).Parse(import.meta.url);
			for (let [name, source] of sources) {
				_(this).RegisterSource(name, source);
			}
		}
		catch (error) {
			ThrowHelper.Report(error, 'Unable to read compiled source:');
		}
	};

	_['protected'].RegisterSource=function (name, source) {
		if ((name==='Resource')||(name.split('/').at(-1)==='Resource.js')) {
			((Resource.Module).Default).SetSource(source);
		}
		else {
			((Resource.Module).Default).AddSource(name, source);
		}
	};

	_['protected'].InitializeTypes=async function () {
		try {
			await (_(this).m_typeLoader).InitializeAsync();
		}
		catch (error) {
			ThrowHelper.Report(error, 'Module startup failed:');
		}
	};

	_['protected'].FailLoad=function (component, error) {
		let $this=_(component);
		$this.m_loading=false;
		($this.m_workspace)?.Dispose();
		$this.m_workspace=null;
		$this.m_error=error;
		if (typeof ThrowHelper!=='undefined') {
			ThrowHelper.Report(error);
		}
		try {
			component.forceUpdate();
		}
		catch (renderError) {
			if (typeof ThrowHelper!=='undefined') {
				ThrowHelper.Report(renderError, 'Unable to display the load failure:');
			}
		}
	};

	_['public'].render=function () {
		let $this=_(this);
		let content;
		if (null!=$this.m_workspace) {
			return null;
		}
		else {
			let progress=$this.m_progress;
			let percent=0<progress.Total?Math.round(progress.Completed*100/progress.Total):0;
			content=React.createElement('div', {style: {position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#090e19', color: '#e5e7eb', fontFamily: 'system-ui, sans-serif'}}
				, React.createElement('div', {style: {width: 360, maxWidth: '85vw'}}
					, React.createElement('h2', null, 'FlowAssistant')
					, React.createElement('div', {style: {fontSize: 12, marginBottom: 8}}, null!=$this.m_error?String(($this.m_error).message??$this.m_error):''===progress.File?'Loading…':progress.File)
					, React.createElement('div', {role: 'progressbar', 'aria-valuenow': progress.Completed, 'aria-valuemin': 0, 'aria-valuemax': progress.Total, style: {height: 5, background: '#263248', borderRadius: 5}}
						, React.createElement('div', {style: {height: '100%', width: percent+'%', background: '#6959ff', borderRadius: 5}}))
					, React.createElement('div', {style: {fontSize: 11, marginTop: 6, textAlign: 'right'}}, `${progress.Completed} / ${progress.Total}`)
					, null!=$this.m_error?React.createElement('button', {type: 'button', onClick: $this.m_reload, style: {marginTop: 12, padding: '7px 14px'}}, 'Reload'):null));
		}
		return content;
	};

	_['public'].componentWillUnmount=function () {
		(_(this).m_workspace)?.Dispose();
		(_(this).m_diagnostics)?.Dispose();
	};

	_['protected'].m_workspace=null;
	_['protected'].m_typeLoader=null;
	_['protected'].m_imageService=null;
	_['protected'].m_videoService=null;
	_['protected'].m_diagnostics=null;
	_['protected'].m_error=null;
	_['protected'].m_loading=false;
	_['protected'].m_progress=null;
	_['protected'].m_reload=null;
});

export default App;
